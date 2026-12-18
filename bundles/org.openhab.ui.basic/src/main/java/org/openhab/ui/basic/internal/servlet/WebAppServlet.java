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
import java.util.List;
import java.util.Map;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.openhab.core.config.core.ConfigurableService;
import org.openhab.core.io.rest.auth.AuthFilter;
import org.openhab.core.io.rest.sitemap.SitemapSubscriptionService;
import org.openhab.core.sitemap.LinkableWidget;
import org.openhab.core.sitemap.Sitemap;
import org.openhab.core.sitemap.Widget;
import org.openhab.core.sitemap.registry.SitemapRegistry;
import org.openhab.ui.basic.internal.WebAppConfig;
import org.openhab.ui.basic.internal.render.PageRenderer;
import org.openhab.ui.basic.render.RenderException;
import org.osgi.framework.BundleContext;
import org.osgi.framework.Constants;
import org.osgi.service.component.annotations.Activate;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Deactivate;
import org.osgi.service.component.annotations.Modified;
import org.osgi.service.component.annotations.Reference;
import org.osgi.service.servlet.whiteboard.propertytypes.HttpWhiteboardServletAsyncSupported;
import org.osgi.service.servlet.whiteboard.propertytypes.HttpWhiteboardServletName;
import org.osgi.service.servlet.whiteboard.propertytypes.HttpWhiteboardServletPattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.servlet.Servlet;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * This is the main servlet for the Basic UI.
 * It serves the Html code based on the sitemap model.
 *
 * @author Kai Kreuzer - Initial contribution and API
 * @author Vlad Ivanov - Basic UI changes
 * @author Laurent Garnier - New page /basicui/app/settings
 */
@Component(immediate = true, service = Servlet.class, configurationPid = "org.openhab.basicui", //
        property = Constants.SERVICE_PID + "=org.openhab.basicui")
@ConfigurableService(category = "ui", label = "Basic UI", description_uri = WebAppServlet.CONFIG_URI)
@HttpWhiteboardServletAsyncSupported(asyncSupported = true)
@HttpWhiteboardServletName(WebAppServlet.SERVLET_PATH)
@HttpWhiteboardServletPattern(WebAppServlet.SERVLET_PATH + "/*")
@NonNullByDefault
public class WebAppServlet extends HttpServlet {

    private final Logger logger = LoggerFactory.getLogger(WebAppServlet.class);

    private static final long serialVersionUID = 3443749654545136365L;

    protected static final String CONFIG_URI = "ui:basic";

    /** the name of the servlet to be used in the URL */
    public static final String SERVLET_PATH = "/basicui/app";

    private static final String CONTENT_TYPE_ASYNC = "application/xml;charset=UTF-8";
    private static final String CONTENT_TYPE = "text/html;charset=UTF-8";

    private final PageRenderer renderer;
    private final SitemapSubscriptionService subscriptions;
    private final AuthFilter authFilter;
    private final WebAppConfig config = new WebAppConfig();
    protected final SitemapRegistry sitemapRegistry;

    @Activate
    public WebAppServlet(final @Reference SitemapSubscriptionService subscriptions,
            final @Reference PageRenderer renderer, final @Reference SitemapRegistry sitemapRegistry,
            final @Reference AuthFilter authFilter) {
        this.subscriptions = subscriptions;
        this.renderer = renderer;
        this.sitemapRegistry = sitemapRegistry;
        this.authFilter = authFilter;
        logger.debug("Basic UI servlet started");
    }

    @Activate
    protected void activate(Map<String, Object> configProps, BundleContext bundleContext) {
        modified(configProps);
    }

    @Modified
    protected void modified(Map<String, Object> configProps) {
        logger.debug("Basic UI servlet applying configuration");
        config.applyConfig(configProps);
        renderer.setConfig(config);
    }

    @Deactivate
    protected void deactivate() {
        logger.debug("Stopped Basic UI servlet");
    }

    private void showSitemapList(ServletResponse res) throws IOException, RenderException {
        res.setContentType(CONTENT_TYPE);
        res.getWriter().append(renderer.renderSitemapList(sitemapRegistry));
    }

    private void showSettings(ServletResponse res) throws IOException, RenderException {
        res.setContentType(CONTENT_TYPE);
        res.getWriter().append(renderer.renderSettings());
    }

    @Override
    protected void service(@NonNullByDefault({}) HttpServletRequest req, @NonNullByDefault({}) HttpServletResponse res)
            throws ServletException, IOException {
        logger.debug("Servlet request received!");

        res.setHeader("Cache-Control", "no-store");
        try {
            if (!BasicUIAccess.isAllowed(authFilter, req)) {
                res.setStatus(HttpServletResponse.SC_FORBIDDEN);
                res.setContentType(CONTENT_TYPE);
                res.getWriter().append(renderer.renderAccessDenied());
                return;
            }

            if ("/settings".equals(req.getPathInfo())) {
                showSettings(res);
                return;
            }

            String sitemapName = req.getParameter("sitemap");
            String widgetId = req.getParameter("w");
            String subscriptionId = req.getParameter("subscriptionId");
            boolean async = "true".equalsIgnoreCase(req.getParameter("__async"));

            if (sitemapName == null) {
                sitemapName = config.getDefaultSitemap();
            }

            Sitemap sitemap = sitemapRegistry.get(sitemapName);
            if (sitemap == null) {
                showSitemapList(res);
                return;
            }

            StringBuilder result = new StringBuilder();
            if (widgetId == null || widgetId.isEmpty() || widgetId.equals(sitemapName)) {
                // we are at the homepage, so we render the children of the sitemap root node
                if (subscriptionId != null) {
                    if (subscriptions.exists(subscriptionId)) {
                        subscriptions.updateSubscriptionLocation(subscriptionId, sitemap.getName(), sitemapName);
                    } else {
                        logger.debug("Basic UI requested a non-existing event subscription id ({})", subscriptionId);
                    }
                }
                String label = sitemap.getLabel();
                label = label != null ? label : sitemapName;
                List<Widget> children = renderer.getItemUIRegistry().getChildren(sitemap);
                result.append(renderer.processPage(sitemapName, sitemapName, label, children, async));
            } else if (!"Colorpicker".equals(widgetId) && !"Colortemperaturepicker".equals(widgetId)) {
                // we are on some subpage, so we have to render the children of the widget that has been selected
                if (subscriptionId != null) {
                    if (subscriptions.exists(subscriptionId)) {
                        subscriptions.updateSubscriptionLocation(subscriptionId, sitemap.getName(), widgetId);
                    } else {
                        logger.debug("Basic UI requested a non-existing event subscription id ({})", subscriptionId);
                    }
                }
                Widget w = renderer.getItemUIRegistry().getWidget(sitemap, widgetId);
                if (w != null) {
                    String label = renderer.getItemUIRegistry().getLabel(w);
                    if (label == null) {
                        label = "undefined";
                    }
                    if (!(w instanceof LinkableWidget)) {
                        throw new RenderException("Widget '" + w + "' can not have any content");
                    }
                    List<Widget> children = renderer.getItemUIRegistry().getChildren((LinkableWidget) w);
                    result.append(renderer.processPage(renderer.getItemUIRegistry().getWidgetId(w), sitemapName, label,
                            children, async));
                }
            }
            res.setContentType(async ? CONTENT_TYPE_ASYNC : CONTENT_TYPE);
            res.getWriter().append(result);
            res.getWriter().close();
        } catch (RenderException e) {
            throw new ServletException(e.getMessage(), e);
        }
    }
}
