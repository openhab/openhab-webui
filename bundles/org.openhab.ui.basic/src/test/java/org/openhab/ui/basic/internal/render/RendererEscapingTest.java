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
package org.openhab.ui.basic.internal.render;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.net.MalformedURLException;
import java.net.URL;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.openhab.core.i18n.LocaleProvider;
import org.openhab.core.i18n.TranslationProvider;
import org.openhab.core.library.items.StringItem;
import org.openhab.core.library.types.RawType;
import org.openhab.core.library.types.StringType;
import org.openhab.core.sitemap.Image;
import org.openhab.core.sitemap.Input;
import org.openhab.core.sitemap.Mapping;
import org.openhab.core.sitemap.Selection;
import org.openhab.core.sitemap.Video;
import org.openhab.core.sitemap.Widget;
import org.openhab.core.ui.items.ItemUIRegistry;
import org.openhab.ui.basic.render.RenderException;
import org.openhab.ui.basic.render.WidgetRenderer;
import org.osgi.framework.Bundle;
import org.osgi.framework.BundleContext;

/**
 * Tests that the renderers escape item states and labels before they put them into the page.
 *
 * @author Dan Cunningham - Initial contribution
 */
@NonNullByDefault
class RendererEscapingTest {

    private final BundleContext bundleContext = mock(BundleContext.class);
    private final TranslationProvider i18nProvider = mock(TranslationProvider.class);
    private final ItemUIRegistry itemUIRegistry = mock(ItemUIRegistry.class);
    private final LocaleProvider localeProvider = mock(LocaleProvider.class);

    @BeforeEach
    void setUp() {
        Bundle bundle = mock(Bundle.class);
        when(bundleContext.getBundle()).thenReturn(bundle);
        when(bundle.getEntry(anyString())).thenAnswer(invocation -> snippetSource(invocation.getArgument(0)));
        when(itemUIRegistry.getWidgetId(any())).thenReturn("0100");
        when(itemUIRegistry.getVisiblity(any())).thenReturn(true);
    }

    @Test
    void imageEscapesTheMediaTypeOfARawState() throws RenderException {
        Image image = mock(Image.class);
        // A real RawType can no longer hold this media type since openHAB 5.3.0, so the state is a mock.
        RawType state = mock(RawType.class);
        when(state.toFullString()).thenReturn("data:image/png\" onerror=\"alert(1);base64,iVBORw0KGgo=");
        when(itemUIRegistry.getState(image)).thenReturn(state);

        String html = render(new ImageRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), image);

        assertThat(html,
                containsString("<img src=\"data:image/png&quot; onerror=&quot;alert(1);base64,iVBORw0KGgo=\" />"));
        assertThat(html, not(containsString("onerror=\"")));
    }

    @Test
    void imageKeepsTheDataUrlOfAPngState() throws RenderException {
        Image image = mock(Image.class);
        byte[] png = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', (byte) 0xff, (byte) 0xfe };
        when(itemUIRegistry.getState(image)).thenReturn(new RawType(png, "image/png"));

        String html = render(new ImageRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), image);

        assertThat(html, containsString(
                "<img src=\"data:image/png;base64," + Base64.getEncoder().encodeToString(png) + "\" />"));
    }

    @Test
    void videoEscapesTheStreamUrlFromAStringState() throws RenderException {
        Video video = mock(Video.class);
        when(video.getEncoding()).thenReturn("hls");
        when(itemUIRegistry.getState(video))
                .thenReturn(new StringType("https://camera.example/live.m3u8\" onloadstart=\"alert(1)"));

        String html = render(new VideoRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), video);

        assertThat(html, containsString("src=\"https://camera.example/live.m3u8&quot; onloadstart=&quot;alert(1)\""));
        assertThat(html, not(containsString("onloadstart=\"")));
    }

    @Test
    void videoLeavesSnippetPlaceholdersInTheStreamUrlAlone() throws RenderException {
        Video video = mock(Video.class);
        when(video.getEncoding()).thenReturn("hls");
        when(itemUIRegistry.getState(video))
                .thenReturn(new StringType("https://camera.example/%media_type% onloadstart=alert(1) "));

        String html = render(new VideoRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), video);

        assertThat(html, containsString("src=\"https://camera.example/%media_type% onloadstart=alert(1) \" "
                + "type=\"application/vnd.apple.mpegurl\""));
    }

    @Test
    void inputEscapesAStringStateShownWithoutAPattern() throws Exception {
        Input input = mock(Input.class);
        when(input.getItem()).thenReturn("Note");
        when(itemUIRegistry.getItem("Note")).thenReturn(new StringItem("Note"));
        when(itemUIRegistry.getLabel(input)).thenReturn("Note");
        when(itemUIRegistry.getState(input)).thenReturn(new StringType("hello\" autofocus onfocus=\"alert(1)"));

        String html = render(new InputRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), input);

        assertThat(html, containsString("value=\"hello&quot; autofocus onfocus=&quot;alert(1)\""));
        assertThat(html, not(containsString("onfocus=\"")));
    }

    @Test
    void inputDoesNotShowTheScriptOfAnInlineTransformation() throws Exception {
        String html = renderInputWithPattern("JS(| fetch('http://host/?key=secret&v=' + input)):%s", "transformed");

        assertThat(html, containsString("value=\"transformed\""));
        assertThat(html, not(containsString("secret")));
        assertThat(html, not(containsString("mdl-form__input-prefix")));
        assertThat(html, not(containsString("mdl-form__input-postfix")));
    }

    @Test
    void inputKeepsThePrefixAndPostfixOfAPatternWithoutATransformation() throws Exception {
        String html = renderInputWithPattern("about %s pieces", "about 5 pieces");

        assertThat(html, containsString("<span class=\"mdl-form__input-prefix\">about </span>"));
        assertThat(html, containsString("<span class=\"mdl-form__input-postfix\"> pieces</span>"));
        assertThat(html, containsString("value=\"5\""));
    }

    @Test
    void selectionEscapesTheLabelOfTheSelectedOption() throws Exception {
        Selection selection = mock(Selection.class);
        Mapping mapping = mock(Mapping.class);
        when(mapping.getCmd()).thenReturn("1");
        when(mapping.getLabel()).thenReturn("<img src=x onerror=alert(1)>");
        when(selection.getItem()).thenReturn("Source");
        when(selection.getMappings()).thenReturn(List.of(mapping));
        when(itemUIRegistry.getItem("Source")).thenReturn(new StringItem("Source"));
        when(itemUIRegistry.getState(selection)).thenReturn(new StringType("1"));

        String html = render(new SelectionRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider),
                selection);

        assertThat(selectionHeader(html), is("&lt;img src=x onerror=alert(1)&gt;"));
        assertThat(html, not(containsString("<img src=x")));
    }

    @Test
    void selectionLeavesSnippetPlaceholdersInTheCommandAlone() throws Exception {
        Selection selection = mock(Selection.class);
        Mapping mapping = mock(Mapping.class);
        String command = "x%checked% onfocus=alert(1) autofocus ";
        when(mapping.getCmd()).thenReturn(command);
        when(mapping.getLabel()).thenReturn("Option");
        when(selection.getItem()).thenReturn("Source");
        when(selection.getMappings()).thenReturn(List.of(mapping));
        when(itemUIRegistry.getItem("Source")).thenReturn(new StringItem("Source"));
        when(itemUIRegistry.getState(selection)).thenReturn(new StringType(command));

        String html = render(new SelectionRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider),
                selection);

        assertThat(html, containsString(
                "<input type=\"radio\" checked=\"true\" id=\"radio_Source_x%checked% onfocus=alert(1) autofocus \""));
    }

    private String renderInputWithPattern(String pattern, String value) throws Exception {
        Input input = mock(Input.class);
        when(input.getItem()).thenReturn("Note");
        when(itemUIRegistry.getItem("Note")).thenReturn(new StringItem("Note"));
        when(itemUIRegistry.getLabel(input)).thenReturn("Note [" + value + "]");
        when(itemUIRegistry.getFormatPattern(input)).thenReturn(pattern);
        when(itemUIRegistry.getState(input)).thenReturn(new StringType("5"));

        return render(new InputRenderer(bundleContext, i18nProvider, itemUIRegistry, localeProvider), input);
    }

    private static String render(WidgetRenderer renderer, Widget widget) throws RenderException {
        StringBuilder sb = new StringBuilder();
        renderer.renderWidget(widget, sb, "demo");
        return sb.toString();
    }

    private static String selectionHeader(String html) {
        String start = "<span class=\"mdl-form__value\">";
        int from = html.indexOf(start) + start.length();
        return html.substring(from, html.indexOf("</span>", from)).trim();
    }

    private static URL snippetSource(String entry) throws MalformedURLException {
        return Path.of("snippets-src", entry.substring("snippets/".length())).toUri().toURL();
    }
}
