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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

import java.io.PrintWriter;
import java.io.StringWriter;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.Test;
import org.openhab.core.events.EventPublisher;
import org.openhab.core.io.rest.auth.AnonymousUserSecurityContext;
import org.openhab.core.io.rest.auth.AuthFilter;
import org.openhab.core.io.rest.sitemap.SitemapSubscriptionService;
import org.openhab.core.items.ItemRegistry;
import org.openhab.core.sitemap.registry.SitemapRegistry;
import org.openhab.ui.basic.internal.render.PageRenderer;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Tests authorization at the Basic UI servlet entry points.
 *
 * @author Leo Siepel - Initial contribution
 */
@NonNullByDefault
class BasicUIAccessTest {

    private final AuthFilter authFilter = mock(AuthFilter.class);
    private final HttpServletRequest request = mock(HttpServletRequest.class);
    private final HttpServletResponse response = mock(HttpServletResponse.class);

    @Test
    void deniesPageBeforeAccessingSitemaps() throws Exception {
        SitemapSubscriptionService subscriptions = mock(SitemapSubscriptionService.class);
        SitemapRegistry sitemaps = mock(SitemapRegistry.class);
        PageRenderer renderer = mock(PageRenderer.class);
        StringWriter body = new StringWriter();
        when(response.getWriter()).thenReturn(new PrintWriter(body));
        when(renderer.renderAccessDenied()).thenReturn("Access denied");

        new WebAppServlet(subscriptions, renderer, sitemaps, authFilter).service(request, response);

        verify(response).setStatus(HttpServletResponse.SC_FORBIDDEN);
        assertEquals("Access denied", body.toString());
        verifyNoInteractions(sitemaps, subscriptions);
    }

    @Test
    void deniesCommandsBeforeAccessingItems() throws Exception {
        ItemRegistry items = mock(ItemRegistry.class);
        EventPublisher events = mock(EventPublisher.class);

        new CmdServlet(items, events, authFilter).service(request, response);

        verify(response).setStatus(HttpServletResponse.SC_FORBIDDEN);
        verifyNoInteractions(items, events);
    }

    @Test
    void allowsPageWhenCoreGrantsTheImplicitUserRole() throws Exception {
        PageRenderer renderer = mock(PageRenderer.class);
        when(authFilter.getSecurityContext(request, false)).thenReturn(new AnonymousUserSecurityContext());
        when(request.getPathInfo()).thenReturn("/settings");
        when(response.getWriter()).thenReturn(new PrintWriter(new StringWriter()));
        when(renderer.renderSettings()).thenReturn("Settings");

        new WebAppServlet(mock(SitemapSubscriptionService.class), renderer, mock(SitemapRegistry.class), authFilter)
                .service(request, response);

        verify(renderer).renderSettings();
    }
}
