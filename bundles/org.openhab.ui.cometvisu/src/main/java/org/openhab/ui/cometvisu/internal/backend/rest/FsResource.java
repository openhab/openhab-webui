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

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.eclipse.jdt.annotation.Nullable;
import org.openhab.core.auth.Role;
import org.openhab.core.io.rest.RESTConstants;
import org.openhab.core.io.rest.RESTResource;
import org.openhab.ui.cometvisu.internal.Config;
import org.openhab.ui.cometvisu.internal.ManagerSettings;
import org.openhab.ui.cometvisu.internal.backend.model.rest.ReadResponse;
import org.openhab.ui.cometvisu.internal.util.FileOperationException;
import org.openhab.ui.cometvisu.internal.util.FsUtil;
import org.openhab.ui.cometvisu.internal.util.MountedFile;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.jakartars.whiteboard.JakartarsWhiteboardConstants;
import org.osgi.service.jakartars.whiteboard.propertytypes.JSONRequired;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsApplicationSelect;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsName;
import org.osgi.service.jakartars.whiteboard.propertytypes.JakartarsResource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.annotation.security.RolesAllowed;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Part;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;

/**
 * Filesystem backend for the cometvisu manager.
 *
 * @author Tobias Bräutigam - Initial contribution
 * @author Wouter Born - Migrated to JAX-RS Whiteboard Specification
 * @author Wouter Born - Migrated to OpenAPI annotations
 */
@Component
@JakartarsResource
@JakartarsName(Config.COMETVISU_BACKEND_ALIAS + "/fs")
@JakartarsApplicationSelect("(" + JakartarsWhiteboardConstants.JAKARTA_RS_NAME + "=" + RESTConstants.JAX_RS_NAME + ")")
@JSONRequired
@Path(Config.COMETVISU_BACKEND_ALIAS + "/fs")
@Tag(name = Config.COMETVISU_BACKEND_ALIAS + "/fs")
@NonNullByDefault
public class FsResource implements RESTResource {
    private final Logger logger = LoggerFactory.getLogger(FsResource.class);

    @POST
    @RolesAllowed({ Role.USER, Role.ADMIN })
    @Consumes("text/*")
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Create a text file", responses = { @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "403", description = "not allowed"),
            @ApiResponse(responseCode = "406", description = "File already exists") })
    public Response create(@QueryParam("path") String path, @QueryParam("type") String type,
            @QueryParam("hash") String hash, @Parameter(description = "file content") String body,
            @DefaultValue("false") @QueryParam("force") Boolean force) {
        MountedFile file;
        try {
            file = new MountedFile(path);
            File folder = file.toFile().toPath().getParent().toFile();
            if (!file.exists() || force) {
                if (!file.isReadonlyMount() && folder.canWrite()) {
                    try {
                        FsUtil.getInstance().saveFile(file.toFile(), body, hash);
                        return Response.ok().build();
                    } catch (FileOperationException e) {
                        return FsUtil.createErrorResponse(e);
                    } catch (Exception e) {
                        return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                    }
                } else {
                    return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                }
            } else {
                return FsUtil.createErrorResponse(Status.NOT_ACCEPTABLE, "File already exists");
            }
        } catch (FileOperationException e1) {
            return FsUtil.createErrorResponse(e1);
        }
    }

    @POST
    @RolesAllowed({ Role.USER, Role.ADMIN })
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    @Produces(MediaType.APPLICATION_JSON)
    @Operation(summary = "Create a binary file", responses = { @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "403", description = "not allowed"),
            @ApiResponse(responseCode = "406", description = "File already exists") })
    public Response createBinary(@Context HttpServletRequest request,
            @Parameter(description = "Relative path inside the config folder", required = true) @QueryParam("path") String path,
            @QueryParam("type") String type,
            @Parameter(description = "CRC32 hash of the file content") @QueryParam("hash") String hash) {
        MountedFile target;
        try {
            // The multipart fields "file" and "force" are read from the servlet request, Jersey cannot inject them
            // without a multipart provider.
            MultipartRequestMap map = new MultipartRequestMap(request);
            Part file = map.getFilePart("file");
            boolean force = Boolean.parseBoolean(map.getStringParameter("force"));
            target = new MountedFile(Paths.get(path, getFileName(file)).toString());
            File folder = target.toFile().toPath().getParent().toFile();
            if (!target.exists() || force) {
                if (!target.isReadonlyMount() && folder.canWrite()) {
                    try (InputStream content = file.getInputStream()) {
                        FsUtil.getInstance().saveFile(target.toFile(), content, hash);
                        return Response.ok().build();
                    } catch (FileOperationException e) {
                        return FsUtil.createErrorResponse(e);
                    } catch (Exception e) {
                        return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                    }
                } else {
                    return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                }
            } else {
                return FsUtil.createErrorResponse(Status.NOT_ACCEPTABLE, "File already exists");
            }
        } catch (FileOperationException e1) {
            return FsUtil.createErrorResponse(e1);
        }
    }

    /**
     * Returns the name for an uploaded file. The client chooses the submitted name, so only its last segment is used.
     */
    private static String getFileName(@Nullable Part part) throws FileOperationException {
        if (part == null) {
            throw new FileOperationException("no file in the request", Status.BAD_REQUEST);
        }
        String submittedName = part.getSubmittedFileName();
        String name = submittedName
                .substring(Math.max(submittedName.lastIndexOf('/'), submittedName.lastIndexOf('\\')) + 1);
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            throw new FileOperationException("file name not allowed", Status.FORBIDDEN);
        }
        return name;
    }

    @DELETE
    @Produces(MediaType.APPLICATION_JSON)
    @RolesAllowed({ Role.USER, Role.ADMIN })
    @Operation(summary = "Deletes a file/folder", responses = { @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "403", description = "not allowed"),
            @ApiResponse(responseCode = "404", description = "File/Folder not found"),
            @ApiResponse(responseCode = "406", description = "Folder not empty") })
    public Response delete(
            @Parameter(description = "Relative path inside the config folder", required = true) @QueryParam("path") String path,
            @Parameter(description = "force deletion of non empty folders") @QueryParam("force") Boolean force) {
        MountedFile file;
        try {
            file = new MountedFile(path);
            if (file.exists()) {
                if (file.isDirectory() && file.hasChildren()) {
                    return FsUtil.createErrorResponse(Status.NOT_ACCEPTABLE, "folder not empty");
                }
                if (file.isReadonlyMount() || !file.toFile().canWrite()) {
                    return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                }
                if (FsUtil.getInstance().isInTrash(file.toFile())) {
                    // really delete the file in trash
                    file.toFile().delete();
                    return Response.ok().build();
                } else {
                    // move to trash
                    java.nio.file.Path inTrash = Paths.get(ManagerSettings.getInstance().getTrashPath(),
                            file.getName());
                    try {
                        File trashFolder = new File(ManagerSettings.getInstance().getTrashPath());
                        if (!trashFolder.exists()) {
                            trashFolder.mkdir();
                        }
                        if (Files.move(file.getAbsolutePath(), inTrash, StandardCopyOption.REPLACE_EXISTING) != null) {
                            return Response.ok().build();
                        } else {
                            return FsUtil.createErrorResponse(Status.INTERNAL_SERVER_ERROR, "error moving to trash");
                        }
                    } catch (IOException e) {
                        return FsUtil.createErrorResponse(Status.INTERNAL_SERVER_ERROR, "error moving to trash");
                    }
                }
            } else {
                return FsUtil.createErrorResponse(Status.NOT_FOUND, "file not found");
            }
        } catch (FileOperationException e1) {
            return FsUtil.createErrorResponse(e1);
        }
    }

    @GET
    @Produces({ MediaType.APPLICATION_JSON, MediaType.TEXT_PLAIN, MediaType.APPLICATION_OCTET_STREAM })
    @Operation(summary = "Return directory listing or file content", responses = {
            @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "403", description = "not allowed"),
            @ApiResponse(responseCode = "404", description = "File/Folder not found") })
    public Response read(
            @Parameter(description = "Relative path inside the config folder", required = true, content = @Content(schema = @Schema(implementation = String.class, defaultValue = ""))) @QueryParam("path") String path,
            @Parameter(description = "should the file be downloaded?", content = @Content(schema = @Schema(implementation = Boolean.class, defaultValue = "false"))) @DefaultValue("false") @QueryParam("download") Boolean download,
            @Parameter(description = "also include all sub-folders in the directory listing", content = @Content(schema = @Schema(implementation = Boolean.class, defaultValue = "false"))) @DefaultValue("false") @QueryParam("recursive") Boolean recursive) {
        try {
            MountedFile file = new MountedFile(path);
            logger.debug("read request for: {}", file.getAbsolutePath());
            if (file.exists()) {
                if (file.isDirectory()) {
                    return Response.ok(FsUtil.getInstance().listDir(file, recursive), MediaType.APPLICATION_JSON)
                            .build();
                } else if (download) {
                    return Response.ok(file.toFile(), MediaType.APPLICATION_OCTET_STREAM)
                            .header("Content-Disposition", "attachment; filename=\"" + file.getName() + "\"").build();
                } else {
                    try {
                        String mimetype = Files.probeContentType(file.getAbsolutePath());
                        return Response.ok(file.toFile(), mimetype).build();
                    } catch (IOException e) {
                        // use text type all fallback
                        return Response.ok(file.toFile(), MediaType.TEXT_PLAIN).build();
                    }
                }
            } else if ("backup".equalsIgnoreCase(path)) {
                // backup folder is always requested and will be created on demand, so we pretend as if its there and
                // empty
                return Response.ok(new ReadResponse(), MediaType.APPLICATION_JSON).build();
            } else {
                return FsUtil.createErrorResponse(Status.NOT_FOUND, "file not found: " + file.getAbsolutePath());
            }
        } catch (FileOperationException e) {
            return FsUtil.createErrorResponse(e);
        }
    }

    @PUT
    @RolesAllowed({ Role.USER, Role.ADMIN })
    @Produces(MediaType.APPLICATION_JSON)
    @Consumes({ MediaType.TEXT_PLAIN, MediaType.TEXT_XML })
    @Operation(summary = "Update an existing file", responses = {
            @ApiResponse(responseCode = "200", description = "OK"),
            @ApiResponse(responseCode = "403", description = "forbidden"),
            @ApiResponse(responseCode = "404", description = "File does not exist") })
    public Response update(
            @Parameter(description = "Relative path inside the config folder", required = true) @QueryParam("path") String path,
            @Parameter(description = "file content") String body,
            @Parameter(description = "CRC32 hash value of the file content", content = @Content(schema = @Schema(implementation = String.class, defaultValue = "ignore"))) @DefaultValue("ignore") @QueryParam("hash") String hash) {
        try {
            MountedFile target = new MountedFile(path);
            if (target.exists()) {
                if (target.canWrite()) {
                    try {
                        FsUtil.getInstance().saveFile(target.toFile(), body, hash);
                        return Response.ok().build();
                    } catch (FileOperationException e) {
                        return FsUtil.createErrorResponse(e);
                    } catch (Exception e) {
                        return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                    }
                } else {
                    return FsUtil.createErrorResponse(Status.FORBIDDEN, "forbidden");
                }
            } else {
                return FsUtil.createErrorResponse(Status.NOT_FOUND, "not found");
            }
        } catch (FileOperationException e) {
            return FsUtil.createErrorResponse(e);
        }
    }
}
