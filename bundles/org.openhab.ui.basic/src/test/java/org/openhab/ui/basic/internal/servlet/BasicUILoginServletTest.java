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

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.openhab.core.auth.AuthenticatedUser;
import org.openhab.core.auth.Role;
import org.openhab.core.auth.UserRegistry;
import org.openhab.core.auth.UserSession;
import org.openhab.core.io.rest.auth.AuthFilter;
import org.openhab.ui.basic.internal.render.PageRenderer;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.ws.rs.core.SecurityContext;

/**
 * Tests the Basic UI authorization callback and servlet session.
 *
 * @author Leo Siepel - Initial contribution
 */
@NonNullByDefault
class BasicUILoginServletTest {

    private static final String ORIGIN = "https://openhab.local";

    private final Map<String, Object> attributes = new HashMap<>();
    private final AuthFilter filter = mock(AuthFilter.class);
    private final PageRenderer renderer = mock(PageRenderer.class);
    private final UserRegistry userRegistry = mock(UserRegistry.class);
    private final BasicUILoginServlet servlet = new BasicUILoginServlet(filter, renderer, userRegistry);
    private final HttpSession session = mock(HttpSession.class);

    private HttpServletRequest request() {
        when(session.getAttribute(anyString())).thenAnswer(call -> attributes.get(call.getArgument(0)));
        doAnswer(call -> {
            attributes.put(call.getArgument(0), call.getArgument(1));
            return null;
        }).when(session).setAttribute(anyString(), any());
        doAnswer(call -> {
            attributes.remove(call.getArgument(0));
            return null;
        }).when(session).removeAttribute(anyString());

        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getRequestURL()).thenReturn(new StringBuffer(ORIGIN + BasicUILoginServlet.PATH));
        when(request.getSession()).thenReturn(session);
        when(request.getSession(false)).thenReturn(session);
        return request;
    }

    private Map<String, String> startLogin(HttpServletRequest request) throws Exception {
        HttpServletResponse start = mock(HttpServletResponse.class);
        servlet.doGet(request, start);
        ArgumentCaptor<String> redirect = ArgumentCaptor.forClass(String.class);
        verify(start).sendRedirect(redirect.capture());
        URI target = URI.create(redirect.getValue());
        Map<String, String> query = new HashMap<>();
        for (String entry : target.getRawQuery().split("&")) {
            String[] pair = entry.split("=", 2);
            query.put(pair[0], URLDecoder.decode(pair[1], StandardCharsets.UTF_8));
        }

        assertEquals("/auth", target.getPath());
        assertEquals(ORIGIN + BasicUILoginServlet.PATH, query.get("redirect_uri"));
        assertEquals("S256", query.get("code_challenge_method"));
        return query;
    }

    @Test
    void acceptsOnlyTheMatchingCallbackAndUsesS256() throws Exception {
        HttpServletRequest request = request();
        Map<String, String> query = startLogin(request);
        when(request.getParameter("code")).thenReturn("authorization-code");
        when(request.getParameter("state")).thenReturn("unrelated-state");

        HttpServletResponse denied = mock(HttpServletResponse.class);
        servlet.doGet(request, denied);
        verify(denied).sendError(HttpServletResponse.SC_BAD_REQUEST);
        verifyNoInteractions(renderer);

        when(request.getParameter("state")).thenReturn(query.get("state"));
        HttpServletResponse accepted = mock(HttpServletResponse.class);
        when(accepted.getWriter()).thenReturn(new PrintWriter(new StringWriter()));
        when(renderer.renderLoginCallback(anyString(), anyString())).thenReturn("Signing in");
        servlet.doGet(request, accepted);

        ArgumentCaptor<String> verifier = ArgumentCaptor.forClass(String.class);
        verify(renderer).renderLoginCallback(eq(query.get("redirect_uri")), verifier.capture());
        byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(verifier.getValue().getBytes(StandardCharsets.US_ASCII));
        assertEquals(query.get("code_challenge"), Base64.getUrlEncoder().withoutPadding().encodeToString(digest));

        HttpServletResponse replayed = mock(HttpServletResponse.class);
        servlet.doGet(request, replayed);
        verify(replayed).sendError(HttpServletResponse.SC_BAD_REQUEST);
    }

    @Test
    void acceptsAValidTokenOnlyFromTheSameOriginAndClearsItOnLogout() throws Exception {
        HttpServletRequest request = request();
        when(request.getHeader("X-OPENHAB-TOKEN")).thenReturn("access-token");
        when(request.getHeader("Origin")).thenReturn("https://other.example");
        HttpServletResponse denied = mock(HttpServletResponse.class);
        servlet.doPost(request, denied);

        verify(denied).setStatus(HttpServletResponse.SC_FORBIDDEN);
        verifyNoInteractions(filter);
        assertFalse(BasicUILoginServlet.hasSession(filter, request));

        SecurityContext context = mock(SecurityContext.class);
        when(context.isUserInRole(Role.USER)).thenReturn(true);
        when(filter.getSecurityContext("access-token")).thenReturn(context);
        when(request.getHeader("Origin")).thenReturn(ORIGIN);
        HttpServletResponse noLogin = mock(HttpServletResponse.class);
        servlet.doPost(request, noLogin);
        verify(noLogin).setStatus(HttpServletResponse.SC_UNAUTHORIZED);

        Map<String, String> login = startLogin(request);
        when(request.getParameter("code")).thenReturn("authorization-code");
        when(request.getParameter("state")).thenReturn(login.get("state"));
        HttpServletResponse callback = mock(HttpServletResponse.class);
        when(callback.getWriter()).thenReturn(new PrintWriter(new StringWriter()));
        servlet.doGet(request, callback);
        HttpServletResponse accepted = mock(HttpServletResponse.class);
        servlet.doPost(request, accepted);

        verify(accepted).setStatus(HttpServletResponse.SC_NO_CONTENT);
        verify(request).changeSessionId();
        assertTrue(BasicUILoginServlet.hasSession(filter, request));

        HttpServletResponse loggedOut = mock(HttpServletResponse.class);
        servlet.doDelete(request, loggedOut);
        verify(loggedOut).setStatus(HttpServletResponse.SC_NO_CONTENT);
        assertFalse(BasicUILoginServlet.hasSession(filter, request));

        HttpServletResponse staleRefresh = mock(HttpServletResponse.class);
        servlet.doPost(request, staleRefresh);
        verify(staleRefresh).setStatus(HttpServletResponse.SC_UNAUTHORIZED);
    }

    @Test
    void restoresAnExpiredServletSessionOnlyWithAnActiveBasicUiGrant() throws Exception {
        HttpServletRequest request = request();
        when(request.getSession(false)).thenReturn(null);
        when(request.getHeader("Origin")).thenReturn(ORIGIN);
        when(request.getHeader("X-OPENHAB-TOKEN")).thenReturn("access-token");
        when(request.getParameter("refresh_token")).thenReturn("refresh-token");

        SecurityContext context = mock(SecurityContext.class);
        when(context.isUserInRole(Role.USER)).thenReturn(true);
        when(context.getUserPrincipal()).thenReturn(() -> "user");
        when(filter.getSecurityContext("access-token")).thenReturn(context);

        AuthenticatedUser user = mock(AuthenticatedUser.class);
        when(userRegistry.get("user")).thenReturn(user);
        String otherClient = ORIGIN + "/other-client";
        when(user.getSessions()).thenReturn(
                List.of(new UserSession("other-session", "refresh-token", otherClient, otherClient, "user")));
        HttpServletResponse wrongClient = mock(HttpServletResponse.class);
        servlet.doPost(request, wrongClient);
        verify(wrongClient).setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        verify(request, never()).getSession();

        String clientId = ORIGIN + BasicUILoginServlet.PATH;
        when(user.getSessions())
                .thenReturn(List.of(new UserSession("basic-ui-session", "refresh-token", clientId, clientId, "user")));
        HttpServletResponse restored = mock(HttpServletResponse.class);
        servlet.doPost(request, restored);
        verify(restored).setStatus(HttpServletResponse.SC_NO_CONTENT);
        verify(request).getSession();
        verify(request).changeSessionId();
        when(request.getSession(false)).thenReturn(session);
        assertTrue(BasicUILoginServlet.hasSession(filter, request));

        when(user.getSessions()).thenReturn(List.of());
        servlet.doDelete(request, mock(HttpServletResponse.class));
        HttpServletResponse revoked = mock(HttpServletResponse.class);
        servlet.doPost(request, revoked);
        verify(revoked).setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        assertFalse(BasicUILoginServlet.hasSession(filter, request));
    }
}
