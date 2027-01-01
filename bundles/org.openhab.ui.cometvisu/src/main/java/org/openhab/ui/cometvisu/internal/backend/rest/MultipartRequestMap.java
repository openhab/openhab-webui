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

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UnsupportedEncodingException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

import jakarta.servlet.MultipartConfigElement;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Part;

/**
 * Helper object for getting files from multi-part {@link HttpServletRequest}s.
 *
 * @author Wouter Born - Initial contribution
 */
public class MultipartRequestMap extends HashMap<String, List<Object>> {

    private static final long serialVersionUID = 1L;
    private static final String DEFAULT_ENCODING = "UTF-8";
    // Request attribute Jetty reads the multipart configuration from, see
    // ServletContextRequest.MULTIPART_CONFIG_ELEMENT
    private static final String MULTIPART_CONFIG_ATTRIBUTE = "org.eclipse.jetty.multipartConfig";

    private String encoding;

    public MultipartRequestMap(HttpServletRequest request) {
        this(request, System.getProperty("java.io.tmpdir"));
    }

    public MultipartRequestMap(HttpServletRequest request, String tempLocation) {
        try {
            encoding = request.getCharacterEncoding();
            if (encoding == null) {
                try {
                    encoding = DEFAULT_ENCODING;
                    request.setCharacterEncoding(DEFAULT_ENCODING);
                } catch (UnsupportedEncodingException e) {
                    throw new IllegalStateException("Unsupported encoding: " + encoding, e);
                }
            }

            // The REST servlet is registered without multipart support, so tell Jetty how to parse the parts.
            request.setAttribute(MULTIPART_CONFIG_ATTRIBUTE, new MultipartConfigElement(tempLocation));
            for (Part part : request.getParts()) {
                if (part.getSubmittedFileName() == null) {
                    putMulti(part.getName(), getValue(part));
                } else {
                    // Keep the part itself. Jetty stores its content under a generated name, so nothing is written to
                    // a path that contains the file name sent by the client.
                    putMulti(part.getName(), part);
                }
            }
        } catch (IOException | ServletException e) {
            throw new IllegalStateException("Failed to get request parts", e);
        }
    }

    public String getStringParameter(String name) {
        List<Object> list = get(name);
        return list != null ? (String) list.get(0) : null;
    }

    /**
     * Returns the uploaded file with the given field name.
     *
     * @param name the name of the form field
     * @return the part, or null if the request has no file in this field. Its submitted file name is chosen by the
     *         client and must not be used as a path.
     */
    public Part getFilePart(String name) {
        List<Object> list = get(name);
        return list != null && list.get(0) instanceof Part part ? part : null;
    }

    private String getValue(Part part) throws IOException {
        BufferedReader reader = new BufferedReader(new InputStreamReader(part.getInputStream(), encoding));
        StringBuilder value = new StringBuilder();
        char[] buffer = new char[8192];
        for (int length; (length = reader.read(buffer)) > 0;) {
            value.append(buffer, 0, length);
        }
        return value.toString();
    }

    private <T> void putMulti(final String key, final T value) {
        List<Object> values = super.get(key);

        if (values == null) {
            values = new ArrayList<>();
            values.add(value);
            put(key, values);
        } else {
            values.add(value);
        }
    }
}
