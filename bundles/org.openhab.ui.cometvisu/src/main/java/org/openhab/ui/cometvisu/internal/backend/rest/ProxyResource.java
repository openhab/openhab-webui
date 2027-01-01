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
package org.openhab.ui.cometvisu.internal.backend.rest;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient.Redirect;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.Base64;
import java.util.Set;
import java.util.regex.Pattern;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.openhab.core.io.rest.RESTConstants;
import org.openhab.core.io.rest.RESTResource;
import org.openhab.ui.cometvisu.internal.Config;
import org.openhab.ui.cometvisu.internal.backend.model.rest.ConfigSection;
import org.openhab.ui.cometvisu.internal.backend.model.rest.HiddenConfig;
import org.openhab.ui.cometvisu.internal.util.FsUtil;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.jakartars.whiteboard.JakartarsWhiteboardConstants;
import org.osgi.service.jakartars.whiteboard.propertytypes.JSONRequired;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsApplicationSelect;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsName;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsResource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.google.gson.GsonBuilder;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;

/**
 * Provides the options to proxy network requests for the CometVisu to avoid CORS errors.
 *
 * @author Tobias Bräutigam - Initial contribution
 */
@Component
@JakartarsResource
@JakartarsName(Config.COMETVISU_BACKEND_ALIAS + "/proxy")
@JakartarsApplicationSelect("(" + JakartarsWhiteboardConstants.JAKARTA_RS_NAME + "=" + RESTConstants.JAX_RS_NAME + ")")
@JSONRequired
@Path(Config.COMETVISU_BACKEND_ALIAS + "/proxy")
@Tag(name = Config.COMETVISU_BACKEND_ALIAS + "/proxy")
@NonNullByDefault
public class ProxyResource implements RESTResource {
    private final Logger logger = LoggerFactory.getLogger(ProxyResource.class);

    private static final int MAX_REDIRECTS = 5;
    private static final Set<Integer> REDIRECT_STATUS_CODES = Set.of(301, 302, 303, 307, 308);

    /**
     * Lets the scripts of proxied pages run, but in an origin of their own, so that they have no access to openHAB.
     */
    private static final String CONTENT_SECURITY_POLICY = "sandbox allow-forms allow-modals allow-popups allow-scripts";

    // redirects are checked before they are followed
    HttpClient client = HttpClient.newBuilder().followRedirects(Redirect.NEVER).build();

    @GET
    @Produces({ MediaType.APPLICATION_JSON, MediaType.MEDIA_TYPE_WILDCARD })
    @Operation(summary = "proxy a request", responses = { @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "400", description = "Bad request"),
            @ApiResponse(responseCode = "403", description = "Forbidden"),
            @ApiResponse(responseCode = "404", description = "Not found"),
            @ApiResponse(responseCode = "406", description = "Not Acceptable"),
            @ApiResponse(responseCode = "500", description = "Internal server error") })
    public Response proxy(
            @Parameter(description = "URL this request should be sent to", content = @Content(schema = @Schema(implementation = String.class, defaultValue = ""))) @QueryParam("url") @Nullable String url,
            @Parameter(description = "optional authorization token", content = @Content(schema = @Schema(implementation = String.class, defaultValue = ""))) @QueryParam("auth-type") @Nullable String authType,
            @Parameter(description = "use information from hidden config section", content = @Content(schema = @Schema(implementation = String.class, defaultValue = ""))) @QueryParam("config-section") @Nullable String configSection) {
        ConfigSection sec = null;
        String queryUrl = url != null ? url : "";
        HiddenConfig config = loadHiddenConfig();
        if (configSection != null && !configSection.isBlank()) {
            // read URI and further information
            sec = config.get(configSection);
            if (sec != null) {
                String configUrl = sec.get("uri");
                if (configUrl == null) {
                    return Response.status(Status.INTERNAL_SERVER_ERROR).build();
                }
                queryUrl = configUrl;
            } else {
                return Response.status(Status.NOT_FOUND).build();
            }
        } else if (url == null || url.isBlank()) {
            return Response.status(Status.BAD_REQUEST).build();
        } else {
            if (!isWhitelisted(config, queryUrl)) {
                return Response.status(Status.FORBIDDEN).build();
            }
        }
        logger.info("proxying request to {}", queryUrl);

        String authorization = null;
        if (authType != null && !authType.isEmpty() && sec != null) {
            switch (authType.toLowerCase()) {
                case "basic":
                    String valueToEncode = sec.get("user") + ":" + sec.get("pass");
                    authorization = "Basic " + Base64.getEncoder().encodeToString(valueToEncode.getBytes());
                    break;

                case "bearer":
                    authorization = "Bearer " + sec.get("user");
                    break;
            }
        }
        try {
            URI uri = URI.create(queryUrl);
            HttpResponse<byte[]> response = sendRequest(uri, authorization);
            String location = getRedirectLocation(response);
            for (int redirects = 0; location != null; redirects++) {
                if (redirects == MAX_REDIRECTS) {
                    return FsUtil.createErrorResponse(Status.BAD_GATEWAY, "too many redirects");
                }
                URI target = uri.resolve(location);
                if (!isSameServer(uri, target)) {
                    if (!isWhitelisted(config, target.toString())) {
                        logger.debug("not following the redirect from {} to {}", uri, target);
                        return FsUtil.createErrorResponse(Status.FORBIDDEN, "redirect to another server not allowed");
                    }
                    // the credentials are only meant for the configured server
                    authorization = null;
                }
                uri = target;
                response = sendRequest(uri, authorization);
                location = getRedirectLocation(response);
            }
            byte[] rawData = response.body();
            var builder = Response.status(response.statusCode())
                    .header("Content-Security-Policy", CONTENT_SECURITY_POLICY)
                    .header("X-Content-Type-Options", "nosniff");
            var type = response.headers().firstValue("Content-Type");
            if (type.isPresent()) {
                String contentType = type.get();
                builder.type(contentType);
                if (contentType.equalsIgnoreCase("application/json")) {
                    var json = new GsonBuilder().create().fromJson(new String(rawData), Object.class);
                    builder.entity(json);
                } else if (contentType.startsWith("application/") || contentType.startsWith("text/")) {
                    // any other string type
                    builder.entity(new String(rawData));
                } else {
                    builder.entity(rawData);
                }
            }
            return builder.build();
        } catch (IOException | InterruptedException | IllegalArgumentException e) {
            // an invalid address causes an IllegalArgumentException
            return FsUtil.createErrorResponse(Status.BAD_REQUEST, e.getLocalizedMessage());
        }
    }

    HiddenConfig loadHiddenConfig() {
        return ConfigResource.loadHiddenConfig();
    }

    private HttpResponse<byte[]> sendRequest(URI uri, @Nullable String authorization)
            throws IOException, InterruptedException {
        var requestBuilder = HttpRequest.newBuilder().uri(uri).timeout(Duration.ofMinutes(2));
        if (authorization != null) {
            requestBuilder.header("Authorization", authorization);
        }
        return client.send(requestBuilder.build(), BodyHandlers.ofByteArray());
    }

    private static @Nullable String getRedirectLocation(HttpResponse<byte[]> response) {
        return REDIRECT_STATUS_CODES.contains(response.statusCode())
                ? response.headers().firstValue("Location").orElse(null)
                : null;
    }

    private static boolean isWhitelisted(HiddenConfig config, String url) {
        ConfigSection whiteList = config.get("proxy.whitelist");
        if (whiteList != null) {
            for (String value : whiteList.values()) {
                if (value.startsWith("/") && value.endsWith("/")) {
                    Pattern pattern = Pattern.compile(value.substring(1, value.length() - 1), Pattern.CASE_INSENSITIVE);
                    if (pattern.matcher(url).find()) {
                        return true;
                    }
                } else if (value.equalsIgnoreCase(url)) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Checks whether two addresses belong to the same server. A server may switch from HTTP to HTTPS.
     */
    private static boolean isSameServer(URI from, URI to) {
        String host = from.getHost();
        if (host == null || !host.equalsIgnoreCase(to.getHost())) {
            return false;
        }
        boolean fromHttps = "https".equalsIgnoreCase(from.getScheme());
        boolean toHttps = "https".equalsIgnoreCase(to.getScheme());
        return !fromHttps && toHttps || fromHttps == toHttps && getPort(from) == getPort(to);
    }

    private static int getPort(URI uri) {
        if (uri.getPort() != -1) {
            return uri.getPort();
        }
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }
}
