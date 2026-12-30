/*
 * Copyright (c) 2010-2026 Contributors to the openHAB project
 *
 * See the NOTICE file(s) distributed with this work for additional
 * information.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.openhab.ui.basic.internal.servlet;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.Principal;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicBoolean;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.openhab.core.auth.AuthenticatedUser;
import org.openhab.core.auth.UserRegistry;
import org.openhab.core.io.rest.auth.AuthFilter;
import org.openhab.ui.basic.internal.render.PageRenderer;
import org.openhab.ui.basic.render.RenderException;
import org.osgi.service.component.annotations.Activate;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Reference;
import org.osgi.service.servlet.whiteboard.propertytypes.HttpWhiteboardServletName;
import org.osgi.service.servlet.whiteboard.propertytypes.HttpWhiteboardServletPattern;

import jakarta.servlet.Servlet;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.ws.rs.core.SecurityContext;

/**
 * Starts the Core OAuth flow and associates the resulting access token with the Basic UI servlet session.
 *
 * @author Leo Siepel - Initial contribution
 */
@Component(service = Servlet.class)
@HttpWhiteboardServletName(BasicUILoginServlet.PATH)
@HttpWhiteboardServletPattern(BasicUILoginServlet.PATH)
@NonNullByDefault
public class BasicUILoginServlet extends HttpServlet {

    static final String PATH = "/basicui/auth";

    private static final long serialVersionUID = 1L;
    private static final String LOGIN_ATTRIBUTE = BasicUILoginServlet.class.getName() + ".login";
    private static final String TOKEN_ATTRIBUTE = BasicUILoginServlet.class.getName() + ".token";
    private static final String TOKEN_HEADER = "X-OPENHAB-TOKEN";
    private static final Duration LOGIN_TIMEOUT = Duration.ofMinutes(10);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder BASE64_URL = Base64.getUrlEncoder().withoutPadding();

    private final AuthFilter authFilter;
    private final PageRenderer renderer;
    private final UserRegistry userRegistry;

    @Activate
    public BasicUILoginServlet(@Reference AuthFilter authFilter, @Reference PageRenderer renderer,
            @Reference UserRegistry userRegistry) {
        this.authFilter = authFilter;
        this.renderer = renderer;
        this.userRegistry = userRegistry;
    }

    @Override
    protected void doGet(@NonNullByDefault({}) HttpServletRequest request,
            @NonNullByDefault({}) HttpServletResponse response) throws IOException, ServletException {
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Referrer-Policy", "no-referrer");
        String code = request.getParameter("code");
        String state = request.getParameter("state");
        if (code == null && state == null && request.getParameter("error") == null) {
            startLogin(request, response);
            return;
        }

        HttpSession session = request.getSession(false);
        if (code == null || state == null || session == null
                || !(session.getAttribute(LOGIN_ATTRIBUTE) instanceof LoginAttempt attempt)
                || !attempt.state().equals(state) || Instant.now().isAfter(attempt.expiresAt())
                || !attempt.used().compareAndSet(false, true)) {
            response.sendError(HttpServletResponse.SC_BAD_REQUEST);
            return;
        }

        try {
            response.setContentType("text/html;charset=UTF-8");
            response.getWriter().append(renderer.renderLoginCallback(attempt.redirectUri(), attempt.verifier()));
        } catch (RenderException e) {
            throw new ServletException(e);
        }
    }

    private void startLogin(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String redirectUri = request.getRequestURL().toString();
        String verifier = randomSecret();
        String state = randomSecret();
        HttpSession session = request.getSession();
        session.setAttribute(LOGIN_ATTRIBUTE,
                new LoginAttempt(redirectUri, verifier, state, Instant.now().plus(LOGIN_TIMEOUT), new AtomicBoolean()));

        String encodedUri = URLEncoder.encode(redirectUri, StandardCharsets.UTF_8);
        response.sendRedirect("/auth?response_type=code&scope=user&client_id=" + encodedUri + "&redirect_uri="
                + encodedUri + "&state=" + state + "&code_challenge_method=S256&code_challenge=" + challenge(verifier));
    }

    @Override
    protected synchronized void doPost(@NonNullByDefault({}) HttpServletRequest request,
            @NonNullByDefault({}) HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        if (!isSameOrigin(request)) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            return;
        }

        String token = request.getHeader(TOKEN_HEADER);
        SecurityContext context = token == null ? null : BasicUIAccess.getTokenContext(authFilter, token);
        if (token == null || context == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }

        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(TOKEN_ATTRIBUTE) == null) {
            if (!hasCompletedLogin(session) && !canRestoreSession(request, context)) {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                return;
            }
            if (session == null) {
                session = request.getSession();
            }
            request.changeSessionId();
        }
        session.setAttribute(TOKEN_ATTRIBUTE, token);
        session.removeAttribute(LOGIN_ATTRIBUTE);
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    private static boolean hasCompletedLogin(@Nullable HttpSession session) {
        return session != null && session.getAttribute(LOGIN_ATTRIBUTE) instanceof LoginAttempt attempt
                && attempt.used().get() && !Instant.now().isAfter(attempt.expiresAt());
    }

    private boolean canRestoreSession(HttpServletRequest request, SecurityContext context) {
        String refreshToken = request.getParameter("refresh_token");
        Principal principal = context.getUserPrincipal();
        if (refreshToken == null || principal == null
                || !(userRegistry.get(principal.getName()) instanceof AuthenticatedUser user)) {
            return false;
        }

        // Core can revoke the refresh token while the associated access token is still valid.
        String clientId = request.getRequestURL().toString();
        return user.getSessions().stream().anyMatch(
                session -> clientId.equals(session.getClientId()) && refreshToken.equals(session.getRefreshToken()));
    }

    @Override
    protected synchronized void doDelete(@NonNullByDefault({}) HttpServletRequest request,
            @NonNullByDefault({}) HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        if (!isSameOrigin(request)) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            return;
        }

        HttpSession session = request.getSession(false);
        if (session != null) {
            session.removeAttribute(TOKEN_ATTRIBUTE);
            session.removeAttribute(LOGIN_ATTRIBUTE);
        }
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    static boolean hasSession(AuthFilter authFilter, HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session != null && session.getAttribute(TOKEN_ATTRIBUTE) instanceof String token
                && BasicUIAccess.getTokenContext(authFilter, token) != null;
    }

    private static boolean isSameOrigin(HttpServletRequest request) {
        @Nullable
        String origin = request.getHeader("Origin");
        if (origin == null) {
            return false;
        }
        try {
            URI actual = URI.create(origin);
            URI expected = URI.create(request.getRequestURL().toString());
            return actual.getHost() != null && actual.getHost().equalsIgnoreCase(expected.getHost())
                    && expected.getScheme().equalsIgnoreCase(actual.getScheme()) && actual.getRawUserInfo() == null
                    && actual.getRawPath().isEmpty() && actual.getRawQuery() == null && actual.getRawFragment() == null
                    && effectivePort(actual) == effectivePort(expected);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static int effectivePort(URI uri) {
        return uri.getPort() != -1 ? uri.getPort() : "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }

    private static String randomSecret() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return BASE64_URL.encodeToString(bytes);
    }

    private static String challenge(String verifier) {
        try {
            return BASE64_URL.encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private record LoginAttempt(String redirectUri, String verifier, String state, Instant expiresAt,
            AtomicBoolean used) {
    }
}
