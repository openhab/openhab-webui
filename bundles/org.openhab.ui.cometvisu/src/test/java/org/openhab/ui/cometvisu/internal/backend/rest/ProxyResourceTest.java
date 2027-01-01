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

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.openhab.ui.cometvisu.internal.backend.model.rest.ConfigSection;
import org.openhab.ui.cometvisu.internal.backend.model.rest.HiddenConfig;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import jakarta.ws.rs.core.Response;

/**
 * Tests {@link ProxyResource} with two web servers, which differ in their port.
 *
 * @author Kai Kreuzer - Initial contribution
 */
@NonNullByDefault
public class ProxyResourceTest {

    private static final String CREDENTIALS = "Basic dXNlcjpzZWNyZXQ=";

    private final HiddenConfig config = new HiddenConfig();
    private final List<String> requests = new ArrayList<>();
    private @NonNullByDefault({}) HttpServer server;
    private @NonNullByDefault({}) HttpServer otherServer;
    private @NonNullByDefault({}) ProxyResource proxy;

    @BeforeEach
    public void setUp() throws Exception {
        server = startServer("server");
        otherServer = startServer("other");
        proxy = new ProxyResource() {
            @Override
            HiddenConfig loadHiddenConfig() {
                return config;
            }
        };
    }

    @AfterEach
    public void tearDown() {
        server.stop(0);
        otherServer.stop(0);
    }

    @Test
    public void sectionIsLoadedWithItsCredentials() {
        givenSection("/page");

        assertPage("server", proxy.proxy(null, "basic", "section"));
        assertEquals(List.of("server /page " + CREDENTIALS), requests);
    }

    @Test
    public void unknownSectionIsNotFound() {
        assertEquals(404, proxy.proxy(null, null, "section").getStatus());
    }

    @Test
    public void addressHasToBeWhitelisted() {
        assertEquals(403, proxy.proxy(url(server, "/page"), null, null).getStatus());

        givenWhitelist(url(server, "/other"));
        assertEquals(403, proxy.proxy(url(server, "/page"), null, null).getStatus());

        givenWhitelist(url(server, "/page"));
        assertPage("server", proxy.proxy(url(server, "/page"), null, null));

        givenWhitelist("/^http:\\/\\/localhost:" + server.getAddress().getPort() + "\\/.*$/");
        assertPage("server", proxy.proxy(url(server, "/page"), null, null));
        assertEquals(403, proxy.proxy(url(otherServer, "/page"), null, null).getStatus());
    }

    @Test
    public void invalidAddressIsABadRequest() {
        givenWhitelist("/.*/");

        assertEquals(400, proxy.proxy("no address", null, null).getStatus());
        assertEquals(400, proxy.proxy("file:///etc/passwd", null, null).getStatus());
    }

    @Test
    public void redirectOnTheSameServerIsFollowed() {
        givenSection("/redirect?/page");

        assertPage("server", proxy.proxy(null, "basic", "section"));
        assertEquals(List.of("server /redirect?/page " + CREDENTIALS, "server /page " + CREDENTIALS), requests);
    }

    @Test
    public void redirectToAnotherServerIsRefused() {
        String redirect = "/redirect?" + url(otherServer, "/page");
        givenSection(redirect);
        givenWhitelist(url(server, redirect));

        assertEquals(403, proxy.proxy(null, "basic", "section").getStatus());
        assertEquals(403, proxy.proxy(url(server, redirect), null, null).getStatus());
        assertTrue(requests.stream().noneMatch(request -> request.startsWith("other")), requests.toString());
    }

    @Test
    public void redirectToAWhitelistedAddressIsFollowedWithoutCredentials() {
        givenSection("/redirect?" + url(otherServer, "/page"));
        givenWhitelist(url(otherServer, "/page"));

        assertPage("other", proxy.proxy(null, "basic", "section"));
        assertEquals("other /page null", requests.getLast());
    }

    @Test
    public void endlessRedirectIsStopped() {
        givenSection("/loop");

        assertEquals(502, proxy.proxy(null, null, "section").getStatus());
        assertEquals(6, requests.size());
    }

    @Test
    public void scriptsHaveNoAccessToOpenHAB() {
        givenSection("/page");

        Response response = proxy.proxy(null, null, "section");

        List<String> policy = List.of(response.getHeaderString("Content-Security-Policy").split(" "));
        assertEquals("sandbox", policy.getFirst());
        assertFalse(policy.contains("allow-same-origin"));
        assertEquals("nosniff", response.getHeaderString("X-Content-Type-Options"));
    }

    private void givenSection(String path) {
        ConfigSection section = new ConfigSection();
        section.put("uri", url(server, path));
        section.put("user", "user");
        section.put("pass", "secret");
        config.put("section", section);
    }

    private void givenWhitelist(String entry) {
        ConfigSection section = new ConfigSection();
        section.put("entry", entry);
        config.put("proxy.whitelist", section);
    }

    private static void assertPage(String server, Response response) {
        assertEquals(200, response.getStatus());
        assertEquals("page of " + server, response.getEntity());
    }

    private static String url(HttpServer server, String path) {
        return "http://localhost:" + server.getAddress().getPort() + path;
    }

    private HttpServer startServer(String name) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getByName("localhost"), 0), 0);
        server.createContext("/page", exchange -> {
            logRequest(name, exchange);
            byte[] page = ("page of " + name).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "text/html");
            exchange.sendResponseHeaders(200, page.length);
            exchange.getResponseBody().write(page);
            exchange.close();
        });
        server.createContext("/redirect", exchange -> redirect(name, exchange, exchange.getRequestURI().getQuery()));
        server.createContext("/loop", exchange -> redirect(name, exchange, "/loop"));
        server.start();
        return server;
    }

    private void redirect(String name, HttpExchange exchange, String target) throws IOException {
        logRequest(name, exchange);
        exchange.getResponseHeaders().add("Location", target);
        exchange.sendResponseHeaders(302, -1);
        exchange.close();
    }

    private void logRequest(String name, HttpExchange exchange) {
        requests.add(
                name + " " + exchange.getRequestURI() + " " + exchange.getRequestHeaders().getFirst("Authorization"));
    }
}
