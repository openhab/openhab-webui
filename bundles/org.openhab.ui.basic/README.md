# Basic UI

The Basic UI is a web interface based on Material Design Lite from Google.

## Features

- Responsive layout suitable for various screen sizes
- AJAX navigation
- Live update

## Configuration

```
org.openhab.basicui:defaultSitemap=demo
# Icons can be disabled
org.openhab.basicui:enableIcons=true
# Icons can be shown as PNG or SVG images
# Default: PNG
org.openhab.basicui:iconType=svg
```

## Webview with automatic height

By default a `Webview` widget has the fixed height set by `height=` in the sitemap. A page shown in it can opt in to follow its own content height by adding this to its `<head>`:

```html
<meta name="openhab-webview-height" content="auto">
```

The sitemap `height=` stays as the initial/reserve height. Without the meta nothing changes.

- Only pages served from the same origin as Basic UI are supported (for example `/static/...`). Other origins and browsers without `ResizeObserver` behave as before.
- The frame grows and shrinks with the page. When the mode is active Basic UI sets `data-openhab-webview-height="auto"` on `<html>` and dispatches an `openhab-webview-height` event on the page's `window`, so the page knows it must not stretch to fill the frame (for example by dropping `height: 100vh` or `html { height: 100% }`). Content with `position: absolute` or `fixed` is not counted.
- The height is capped at the larger of 4 screen heights and the sitemap height, and is frozen (with a console warning) if the page grows along with its frame or if the height oscillates.

The contract shared with the other clients is discussed in [#4813](https://github.com/openhab/openhab-webui/issues/4813).

## Accessing Sitemaps

The Basic UI has a default layout showing all things and their corresponding items. You may create your own sitemaps and access them through the basic UI in 2 ways.

1. Set the default sitemap via the UI via Settings -> Basic UI -> Configure, and set the Default Sitemap name.

2. Passing the "sitemap" parameter to the URL used to access the server.

Examples:

1. http://hostname:8080/basicui/app is a valid URL to load your default sitemap or to get a page listing all defined sitemaps when no default sitemap is configured.
2. http://hostname:8080/basicui/app?sitemap=sitemapname is a valid URL to load a particular sitemap.
3. http://hostname:8080/basicui/app/ is an invalid URL due to trailing slash.
4. http://hostname:8080/basicui/app?sitemap=sitemapname/ is an invalid URL due to trailing slash.

## Screenshots:

[![Screenshot 1](doc/screenshot-1.png)](doc/screenshot-1-full.png)
[![Screenshot 2](doc/screenshot-2.png)](doc/screenshot-2-full.png)

