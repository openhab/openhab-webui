## Contributing

## Prerequisites

Basic UI's web resources are built with [Gulp](https://gulpjs.com/).
To build them outside Maven you need:

- NodeJS 24.22.1 or later
- npm 11.19.1 or later

Install the build dependencies once:

```shell
npm install
```

## Sources and generated files

Edit only the sources:

| Source                   | Generated into                                      |
|--------------------------|-----------------------------------------------------|
| `web-src/*.js`           | `src/main/resources/web/*.js` (minified)            |
| `web-src/smarthome.scss` | `src/main/resources/web/smarthome.css` (compressed) |
| `snippets-src/**`        | `src/main/resources/snippets/**`                    |

Never edit the generated CSS/JS by hand: rebuild it with Gulp instead.

## Building

### Production build

```shell
npm run build
```

This runs the default Gulp task, which:

- lints the JavaScript with ESLint (the build fails on errors),
- minifies the JavaScript,
- compiles and compresses the Sass,
- copies the icon fonts and the HTML snippets, adding a build version to the snippets.

No sourcemaps are produced, and any left over from a development build are removed.
This is also what the Maven build runs, so a normal `mvn install` always produces a jar without sourcemaps.

### Development build

```shell
npm run build:dev
```

This does the same as the production build, but also writes a sourcemap (`*.js.map`) next to each minified JavaScript file.
With the browser's developer tools you can then debug the original sources instead of the minified code.

To test a development build in a running openHAB, package it without letting Maven rebuild (and remove the sourcemaps from) the web resources:

```shell
npm run build:dev
mvn install -Dskip.npm
```

Sourcemaps are for local development only.

## Code style

JavaScript is checked with ESLint using the rules in `eslint.json`.
Both builds run it; fix every reported error before submitting.
