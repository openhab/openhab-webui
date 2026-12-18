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

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.openhab.core.auth.AuthenticationException;
import org.openhab.core.auth.Role;
import org.openhab.core.io.rest.auth.AuthFilter;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.core.SecurityContext;

/**
 * Applies openHAB's API access rules to Basic UI requests.
 *
 * @author Leo Siepel - Initial contribution
 */
@NonNullByDefault
final class BasicUIAccess {

    private BasicUIAccess() {
    }

    static boolean isAllowed(AuthFilter authFilter, HttpServletRequest request) throws IOException {
        try {
            return hasUserRole(authFilter.getSecurityContext(request, false));
        } catch (AuthenticationException | IllegalArgumentException e) {
            return false;
        }
    }

    static @Nullable SecurityContext getTokenContext(AuthFilter authFilter, String token) {
        try {
            SecurityContext context = authFilter.getSecurityContext(token);
            return hasUserRole(context) ? context : null;
        } catch (AuthenticationException | IllegalArgumentException e) {
            return null;
        }
    }

    private static boolean hasUserRole(@Nullable SecurityContext context) {
        return context != null && (context.isUserInRole(Role.USER) || context.isUserInRole(Role.ADMIN));
    }
}
