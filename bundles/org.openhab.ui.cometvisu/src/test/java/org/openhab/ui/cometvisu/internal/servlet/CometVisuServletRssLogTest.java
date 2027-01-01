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
package org.openhab.ui.cometvisu.internal.servlet;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.List;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.openhab.core.auth.AuthenticationException;
import org.openhab.core.auth.Role;
import org.openhab.core.events.Event;
import org.openhab.core.events.EventPublisher;
import org.openhab.core.io.rest.auth.AuthFilter;
import org.openhab.core.items.ItemRegistry;
import org.openhab.core.items.events.ItemCommandEvent;
import org.openhab.core.library.items.StringItem;
import org.openhab.core.library.types.StringType;
import org.openhab.core.persistence.HistoricItem;
import org.openhab.core.persistence.QueryablePersistenceService;
import org.openhab.core.types.State;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.ws.rs.core.SecurityContext;

/**
 * Tests the access to the log of persisted items served by {@link CometVisuServlet}.
 *
 * @author Kai Kreuzer - Initial contribution
 */
@NonNullByDefault
public class CometVisuServletRssLogTest {

    private static final String SERVICE_ID = "rsslogtest";

    private @TempDir @NonNullByDefault({}) Path tempDir;
    private final AuthFilter authFilter = mock(AuthFilter.class);
    private final EventPublisher eventPublisher = mock(EventPublisher.class);
    private final ItemRegistry itemRegistry = mock(ItemRegistry.class);
    private final QueryablePersistenceService persistenceService = mock(QueryablePersistenceService.class);
    private final HttpServletRequest request = mock(HttpServletRequest.class);
    private final HttpServletResponse response = mock(HttpServletResponse.class);
    private final StringWriter body = new StringWriter();
    private @NonNullByDefault({}) CometVisuServlet servlet;

    @BeforeEach
    public void setUp() throws Exception {
        when(itemRegistry.getItem("Logger")).thenReturn(new StringItem("Logger"));
        when(persistenceService.getId()).thenReturn(SERVICE_ID);
        when(persistenceService.query(any())).thenReturn(List.of(historicItem("secret entry")));
        CometVisuApp.persistenceServices.put(SERVICE_ID, persistenceService);

        CometVisuApp app = mock(CometVisuApp.class);
        when(app.getAuthFilter()).thenReturn(authFilter);
        when(app.getEventPublisher()).thenReturn(eventPublisher);
        when(app.getItemRegistry()).thenReturn(itemRegistry);
        servlet = new CometVisuServlet(tempDir.toString(), app);

        when(request.getPathInfo()).thenReturn("/plugins/rsslog/rsslog_oh.php");
        when(request.getParameter("f")).thenReturn("Logger");
        when(request.getParameter("j")).thenReturn("1");
        when(response.getWriter()).thenReturn(new PrintWriter(body));
    }

    @AfterEach
    public void tearDown() {
        CometVisuApp.persistenceServices.remove(SERVICE_ID);
    }

    @ParameterizedTest
    @ValueSource(strings = { Role.USER, Role.ADMIN })
    public void logIsSentToUsers(String role) throws Exception {
        givenRole(role);

        servlet.doGet(request, response);

        verify(response, never()).sendError(anyInt());
        assertTrue(body.toString().contains("secret entry"));
    }

    @Test
    public void logIsNotSentWithoutCredentials() throws Exception {
        servlet.doGet(request, response);

        assertRefused(HttpServletResponse.SC_UNAUTHORIZED);
    }

    @Test
    public void entryIsAddedByUsers() throws Exception {
        givenRole(Role.USER);
        when(request.getParameter("c")).thenReturn("message");

        servlet.doGet(request, response);

        verify(response, never()).sendError(anyInt());
        ArgumentCaptor<Event> event = ArgumentCaptor.forClass(Event.class);
        verify(eventPublisher).post(event.capture());
        assertInstanceOf(ItemCommandEvent.class, event.getValue());
        assertEquals("Logger", ((ItemCommandEvent) event.getValue()).getItemName());
    }

    @Test
    public void entryIsNotAddedWithoutCredentials() throws Exception {
        when(request.getParameter("c")).thenReturn("message");

        servlet.doGet(request, response);

        assertRefused(HttpServletResponse.SC_UNAUTHORIZED);
    }

    @Test
    public void logIsNotSentWithoutTheUserRole() throws Exception {
        givenRole("other");

        servlet.doGet(request, response);

        assertRefused(HttpServletResponse.SC_UNAUTHORIZED);
    }

    @Test
    public void logIsNotSentWithInvalidCredentials() throws Exception {
        when(authFilter.getSecurityContext(any(HttpServletRequest.class), anyBoolean()))
                .thenThrow(new AuthenticationException("Invalid token"));

        servlet.doGet(request, response);

        assertRefused(HttpServletResponse.SC_UNAUTHORIZED);
    }

    private void givenRole(String role) throws Exception {
        SecurityContext securityContext = mock(SecurityContext.class);
        when(securityContext.isUserInRole(role)).thenReturn(true);
        when(authFilter.getSecurityContext(any(HttpServletRequest.class), eq(true))).thenReturn(securityContext);
    }

    private void assertRefused(int status) throws Exception {
        verify(response).sendError(status);
        verify(eventPublisher, never()).post(any());
        verify(persistenceService, never()).query(any());
        assertEquals("", body.toString());
    }

    private static HistoricItem historicItem(String text) {
        return new HistoricItem() {
            @Override
            public ZonedDateTime getTimestamp() {
                return ZonedDateTime.now();
            }

            @Override
            public Instant getInstant() {
                return Instant.now();
            }

            @Override
            public State getState() {
                return new StringType(text);
            }

            @Override
            public String getName() {
                return "Logger";
            }
        };
    }
}
