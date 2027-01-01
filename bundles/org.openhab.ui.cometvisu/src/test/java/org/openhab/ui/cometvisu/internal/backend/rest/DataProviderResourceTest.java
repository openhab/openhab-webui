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

import java.util.Set;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.Test;
import org.openhab.core.auth.Role;

import jakarta.annotation.security.RolesAllowed;

/**
 * Tests {@link DataProviderResource}.
 *
 * @author Kai Kreuzer - Initial contribution
 */
@NonNullByDefault
public class DataProviderResourceTest {

    /**
     * Without this annotation, the REST API answers clients without credentials even if they have no implicit user
     * role.
     */
    @Test
    public void needsTheUserRole() {
        RolesAllowed rolesAllowed = DataProviderResource.class.getAnnotation(RolesAllowed.class);

        assertNotNull(rolesAllowed);
        assertEquals(Set.of(Role.USER, Role.ADMIN), Set.of(rolesAllowed.value()));
    }
}
