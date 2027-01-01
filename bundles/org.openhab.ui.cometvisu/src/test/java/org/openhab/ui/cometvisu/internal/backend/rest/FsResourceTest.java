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
import static org.mockito.Mockito.*;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.MockedStatic;
import org.openhab.ui.cometvisu.internal.ManagerSettings;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Part;

/**
 * Tests the upload of files with {@link FsResource}.
 *
 * @author Kai Kreuzer - Initial contribution
 */
@NonNullByDefault
public class FsResourceTest {

    private static final String TMPDIR_PROPERTY = "java.io.tmpdir";
    private static final String CONTENT = "content";

    private final FsResource resource = new FsResource();

    private @TempDir @NonNullByDefault({}) Path root;
    private @NonNullByDefault({}) Path configFolder;
    private @NonNullByDefault({}) MockedStatic<ManagerSettings> settingsProvider;
    private @NonNullByDefault({}) String originalTmpDir;

    @BeforeEach
    public void setUp() throws IOException {
        configFolder = Files.createDirectories(root.resolve("config"));
        Files.createDirectory(configFolder.resolve("media"));
        // file names in the tests are relative to this folder, which used to be the parent of the uploaded files
        Path tmpDir = Files.createDirectory(root.resolve("tmp"));
        originalTmpDir = System.setProperty(TMPDIR_PROPERTY, tmpDir.toString());

        ManagerSettings settings = mock(ManagerSettings.class);
        when(settings.getConfigPath()).thenReturn(configFolder);
        settingsProvider = mockStatic(ManagerSettings.class);
        settingsProvider.when(ManagerSettings::getInstance).thenReturn(settings);
    }

    @AfterEach
    public void tearDown() {
        settingsProvider.close();
        System.setProperty(TMPDIR_PROPERTY, originalTmpDir);
    }

    @Test
    public void uploadIsStoredInTheRequestedFolder() throws Exception {
        assertEquals(200, upload("media", "image.png", CONTENT, false));

        assertEquals(List.of("config/media/image.png"), files());
        assertEquals(CONTENT, Files.readString(configFolder.resolve("media/image.png")));
    }

    @Test
    public void existingFileIsOnlyReplacedWithForce() throws Exception {
        Path file = Files.writeString(configFolder.resolve("media/image.png"), "old");

        assertEquals(406, upload("media", "image.png", CONTENT, false));
        assertEquals("old", Files.readString(file));

        assertEquals(200, upload("media", "image.png", CONTENT, true));
        assertEquals(CONTENT, Files.readString(file));
        assertEquals(List.of("config/media/image.png"), files());
    }

    @ParameterizedTest
    @ValueSource(strings = { "../test.rules", "sub/../../test.rules", "..\\test.rules", "/test.rules",
            "C:\\folder\\test.rules" })
    public void onlyTheLastSegmentOfTheFileNameIsUsed(String fileName) throws Exception {
        assertEquals(200, upload("media", fileName, CONTENT, false));

        assertEquals(List.of("config/media/test.rules"), files());
    }

    @Test
    public void rejectedUploadWritesNoFile() throws Exception {
        assertEquals(403, upload("missing", "../test.rules", CONTENT, false));

        assertEquals(List.of(), files());
    }

    @Test
    public void rejectedUploadDoesNotReplaceAFileOutsideTheConfigFolder() throws Exception {
        Path file = Files.writeString(root.resolve("test.rules"), "old");

        assertEquals(403, upload("missing", "../test.rules", CONTENT, true));

        assertEquals("old", Files.readString(file));
    }

    @ParameterizedTest
    @ValueSource(strings = { "", ".", "..", "folder/", "folder\\..", "hidden.php", "folder/hidden.php" })
    public void invalidFileNamesAreRejected(String fileName) throws Exception {
        assertEquals(403, upload("", fileName, CONTENT, true));

        assertEquals(List.of(), files());
    }

    @Test
    public void requestWithoutFileIsRejected() throws Exception {
        assertEquals(400, upload("media", null, CONTENT, false));

        assertEquals(List.of(), files());
    }

    private int upload(String path, @Nullable String fileName, String content, boolean force) throws Exception {
        Part file = mockPart("file", fileName, content);
        Part forceField = mockPart("force", null, String.valueOf(force));
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getParts()).thenReturn(List.of(file, forceField));
        return resource.createBinary(request, path, "file", "").getStatus();
    }

    private Part mockPart(String name, @Nullable String fileName, String content) throws IOException {
        Part part = mock(Part.class);
        when(part.getName()).thenReturn(name);
        when(part.getSubmittedFileName()).thenReturn(fileName);
        when(part.getInputStream()).thenReturn(new ByteArrayInputStream(content.getBytes(StandardCharsets.UTF_8)));
        return part;
    }

    /**
     * Returns all files below the root folder, so that the tests also notice files outside the config folder.
     */
    private List<String> files() throws IOException {
        try (Stream<Path> paths = Files.walk(root)) {
            return paths.filter(Files::isRegularFile).map(file -> root.relativize(file).toString().replace('\\', '/'))
                    .sorted().toList();
        }
    }
}
