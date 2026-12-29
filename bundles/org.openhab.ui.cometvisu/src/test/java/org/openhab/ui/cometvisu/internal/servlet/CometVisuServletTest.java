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

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.util.Base64;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import jakarta.servlet.ServletConfig;
import jakarta.servlet.ServletContext;
import jakarta.servlet.ServletOutputStream;
import jakarta.servlet.WriteListener;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Tests the cache validators of the files served by {@link CometVisuServlet}.
 *
 * @author Florian Hotze - Initial contribution
 */
@NonNullByDefault
public class CometVisuServletTest {

    private static final String CONTENT = "0123456789abcdef";
    // a time like the one the client download used to give each file
    private static final long INSTALLATION_TIME = 1_700_000_123_456L;

    private @TempDir @NonNullByDefault({}) Path tempDir;
    private @NonNullByDefault({}) Path root;
    private @NonNullByDefault({}) CometVisuServlet servlet;
    private @NonNullByDefault({}) HttpServletRequest request;
    private @NonNullByDefault({}) HttpServletResponse response;
    private final ByteArrayOutputStream body = new ByteArrayOutputStream();

    @BeforeEach
    public void setUp() throws Exception {
        root = Files.createDirectory(tempDir.resolve("root"));
        Path file = Files.writeString(root.resolve("index.html"), CONTENT);
        Files.setLastModifiedTime(file, FileTime.fromMillis(INSTALLATION_TIME));

        servlet = createServlet(root);
        request = mock(HttpServletRequest.class);
        when(request.getPathInfo()).thenReturn("/index.html");
        when(request.getDateHeader(anyString())).thenReturn(-1L);
        response = mockResponse();
    }

    private CometVisuServlet createServlet(Path rootFolder) throws Exception {
        CometVisuServlet servlet = new CometVisuServlet(rootFolder.toString(), mock(CometVisuApp.class));
        ServletConfig config = mock(ServletConfig.class);
        when(config.getServletContext()).thenReturn(mock(ServletContext.class));
        servlet.init(config);
        return servlet;
    }

    private HttpServletResponse mockResponse() throws IOException {
        HttpServletResponse response = mock(HttpServletResponse.class);
        when(response.getOutputStream()).thenReturn(new ServletOutputStream() {
            @Override
            public void write(int b) throws IOException {
                body.write(b);
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setWriteListener(@Nullable WriteListener writeListener) {
            }
        });
        return response;
    }

    private String body() {
        return body.toString(StandardCharsets.UTF_8);
    }

    private static String etag(String content) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
        return "\"" + Base64.getUrlEncoder().withoutPadding().encodeToString(hash) + "\"";
    }

    @Test
    public void servesFileWithContentETagAndWithoutLastModified() throws Exception {
        servlet.doGet(request, response);

        assertEquals(CONTENT, body());
        verify(response).setHeader("ETag", etag(CONTENT));
        verify(response, never()).setDateHeader(eq("Last-Modified"), anyLong());
        verify(response, never()).setHeader(eq("ETag"), contains(String.valueOf(INSTALLATION_TIME)));
    }

    @Test
    public void eTagDoesNotDependOnTheModificationTime() throws Exception {
        Path otherRoot = Files.createDirectory(tempDir.resolve("other"));
        Path otherFile = Files.writeString(otherRoot.resolve("index.html"), CONTENT);
        Files.setLastModifiedTime(otherFile, FileTime.fromMillis(INSTALLATION_TIME + 86_400_000L));
        HttpServletResponse otherResponse = mockResponse();

        servlet.doGet(request, response);
        createServlet(otherRoot).doGet(request, otherResponse);

        verify(response).setHeader("ETag", etag(CONTENT));
        verify(otherResponse).setHeader("ETag", etag(CONTENT));
    }

    @Test
    public void eTagChangesWithTheContent() throws Exception {
        servlet.doGet(request, response);
        Files.writeString(root.resolve("index.html"), "changed");
        HttpServletResponse otherResponse = mockResponse();

        servlet.doGet(request, otherResponse);

        verify(otherResponse).setHeader("ETag", etag("changed"));
    }

    @Test
    public void returnsNotModifiedForMatchingIfNoneMatch() throws Exception {
        when(request.getHeader("If-None-Match")).thenReturn("\"other\", W/" + etag(CONTENT));

        servlet.doGet(request, response);

        assertEquals("", body());
        verify(response).setStatus(HttpServletResponse.SC_NOT_MODIFIED);
        verify(response).setHeader("ETag", etag(CONTENT));
    }

    @Test
    public void ignoresDatePreconditions() throws Exception {
        // the outcome of these preconditions would reveal the modification time of the file
        when(request.getDateHeader("If-Modified-Since")).thenReturn(INSTALLATION_TIME + 1000);
        when(request.getDateHeader("If-Unmodified-Since")).thenReturn(INSTALLATION_TIME - 1000);

        servlet.doGet(request, response);

        assertEquals(CONTENT, body());
        verify(response, never()).setStatus(anyInt());
        verify(response, never()).sendError(anyInt());
    }

    @Test
    public void servesRangeOnlyIfIfRangeMatchesTheETag() throws Exception {
        when(request.getHeader("Range")).thenReturn("bytes=2-5");
        when(request.getHeader("If-Range")).thenReturn(etag(CONTENT));

        servlet.doGet(request, response);

        assertEquals("2345", body());
        verify(response).setStatus(HttpServletResponse.SC_PARTIAL_CONTENT);
    }

    @Test
    public void servesCompleteFileForDateInIfRange() throws Exception {
        when(request.getHeader("Range")).thenReturn("bytes=2-5");
        when(request.getHeader("If-Range")).thenReturn("Tue, 14 Nov 2023 22:15:23 GMT");

        servlet.doGet(request, response);

        assertEquals(CONTENT, body());
        verify(response, never()).setStatus(anyInt());
    }

    @Test
    public void matches() {
        assertTrue(CometVisuServlet.matches("\"abc\"", "\"abc\"", true));
        assertTrue(CometVisuServlet.matches("W/\"abc\"", "\"abc\"", true));
        assertTrue(CometVisuServlet.matches("\"x\" , \"abc\"", "\"abc\"", false));
        assertTrue(CometVisuServlet.matches("*", "\"abc\"", false));

        assertFalse(CometVisuServlet.matches("W/\"abc\"", "\"abc\"", false));
        assertFalse(CometVisuServlet.matches("\"abcd\"", "\"abc\"", true));
    }
}
