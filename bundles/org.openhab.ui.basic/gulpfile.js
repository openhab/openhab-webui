(function() {
	"use strict";

	var
		gulp = require("gulp"),
		replace = require('gulp-replace'),
		sass = require('gulp-sass')(require('sass')),
		uglify = require("gulp-uglify"),
		eslint = require("gulp-eslint");

	var
		sources = {
			js: [ "web-src/auth.js", "web-src/smarthome.js", "web-src/static.js", "web-src/settings.js" ],
			sass: "web-src/smarthome.scss",
			snippets: {
				all: "snippets-src/**",
				versioned: [ "snippets-src/main.html", "snippets-src/main_static.html" ]
			}
		};

	var paths = {
			FontLibs: [
				'./node_modules/material-icons/iconfont/material-icons.woff*',
				'./node_modules/framework7-icons/fonts/Framework7Icons-Regular.woff*',
				'./node_modules/framework7-icons/fonts/Framework7Icons-Regular.ttf'
			]
		};
	
	gulp.task("copyFontLibs", function () {
		return gulp.src(paths.FontLibs, { encoding: false })
			.pipe(gulp.dest('./src/main/resources/web/fonts'));
	});

	gulp.task("css", function() {
		return gulp.src(sources.sass)
			.pipe(sass({style: 'compressed'}).on('error', sass.logError))
			.pipe(gulp.dest("./src/main/resources/web"));
	});

	gulp.task("copyEventSource", function() {
		return gulp.src("node_modules/event-source-polyfill/src/eventsource.min.js", { encoding: false })
			.pipe(gulp.dest("./src/main/resources/web"));
	});

	gulp.task("eslint", function() {
		return gulp.src(sources.js)
			.pipe(eslint({
				configFile: "eslint.json"
			}))
			.pipe(eslint.format())
			.pipe(eslint.failAfterError());
	});

	var
		fs = require("fs"),
		path = require("path"),
		dev = process.argv.includes("--dev");

	var jsDest = "./src/main/resources/web";

	function js (withSourcemaps) {
		return function() {
			if (!withSourcemaps) {
				sources.js.forEach(function(file) {
					fs.rmSync(path.join(jsDest, path.basename(file) + ".map"), { force: true });
				});
			}
			return gulp.src(sources.js, { sourcemaps: withSourcemaps })
				.pipe(uglify())
				.pipe(gulp.dest(jsDest, { sourcemaps: withSourcemaps ? "." : false }));
		};
	}

	gulp.task("js", js(false));
	gulp.task("jsDev", js(true));

	gulp.task("snippetsAll", function() {
		return gulp.src(sources.snippets.all)
			.pipe(gulp.dest("./src/main/resources/snippets"))
	});

	gulp.task("snippetsVersioned", function() {
		// Convert ISO String "2011-10-05T14:48:00.000Z" -> "YYYYMMDDHHmm"
		var buildVersion = new Date().toISOString().slice(0, 16).replaceAll(/[T:-]/g, "");
		return gulp.src(sources.snippets.versioned)
			.pipe(replace("%version%", buildVersion))
			.pipe(gulp.dest("./src/main/resources/snippets"))
	});

	function build(jsTask) {
		return gulp.parallel("css", "copyFontLibs", "copyEventSource", gulp.series("eslint", jsTask),
			gulp.series("snippetsAll", "snippetsVersioned"));
	}

	gulp.task("default", build("js"));
	gulp.task("dev", build("jsDev"));
})();
