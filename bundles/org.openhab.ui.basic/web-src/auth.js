/*eslint-env browser, es6 */

(function() {
	"use strict";

	var authPath = "/basicui/auth",
		appPath = "/basicui/app",
		refreshKey = "openhab.ui.basic:refreshToken",
		returnKey = "openhab.ui.basic:returnTo",
		retryKey = "openhab.ui.basic:sessionRestored",
		tokenHeader = /(?:^|;\s*)X-OPENHAB-AUTH-HEADER=/.test(document.cookie) ? "X-OPENHAB-TOKEN" : "Authorization",
		accessToken = null,
		refresh,
		refreshTimer,
		refreshing,
		signingOut = false;

	function checked(response) {
		if (!response.ok) {
			return Promise.reject(response.status);
		}
		return response;
	}

	function requestToken(params) {
		return fetch("/rest/auth/token", {
			method: "POST",
			body: new URLSearchParams(params),
			redirect: "error"
		}).then(checked).then(function(response) { return response.json(); });
	}

	function requestSession(method, token, body) {
		return fetch(authPath, {
			method: method,
			headers: token ? { "X-OPENHAB-TOKEN": token } : {},
			body: body,
			redirect: "error"
		}).then(checked);
	}

	function updateLogoutButton() {
		var button = document.getElementById("basic-logout");
		if (button) {
			button.hidden = !accessToken || !localStorage.getItem(refreshKey);
		}
	}

	function installToken(data, previousRefreshToken) {
		if (signingOut || (previousRefreshToken !== null && localStorage.getItem(refreshKey) !== previousRefreshToken)) {
			return Promise.resolve(false);
		}
		return requestSession("POST", data.access_token).catch(function(status) {
			if (status !== 401 || previousRefreshToken === null) {
				throw status;
			}
			if (signingOut || localStorage.getItem(refreshKey) !== previousRefreshToken) {
				return null;
			}
			return requestSession("POST", data.access_token, new URLSearchParams({ refresh_token: data.refresh_token }));
		}).then(function(sessionResponse) {
			if (!sessionResponse || (previousRefreshToken !== null && localStorage.getItem(refreshKey) !== previousRefreshToken)) {
				return false;
			}
			localStorage.setItem(refreshKey, data.refresh_token);
			accessToken = data.access_token;
			updateLogoutButton();
			clearTimeout(refreshTimer);
			// Refresh before the token expires or the servlet session becomes idle.
			var refreshDelay = Math.min(20 * 60, data.expires_in - 60);
			refreshTimer = setTimeout(refresh, Math.max(1000, refreshDelay * 1000));
			return true;
		});
	}

	function reloadAfterRestore(restored) {
		if (restored && document.getElementById("basic-login") && !sessionStorage.getItem(retryKey)) {
			sessionStorage.setItem(retryKey, "true");
			window.location.reload();
		}
	}

	refresh = function() {
		if (refreshing) {
			return refreshing;
		}
		var refreshToken = localStorage.getItem(refreshKey);
		if (!refreshToken || signingOut) {
			return Promise.resolve(false);
		}
		refreshing = requestToken({
			grant_type: "refresh_token",
			client_id: window.location.origin + authPath,
			refresh_token: refreshToken
		}).then(function(data) {
			return installToken(data, refreshToken);
		}, function(status) {
			if (signingOut || localStorage.getItem(refreshKey) !== refreshToken) {
				return false;
			}
			if (status === 400 || status === 401 || status === 403) {
				localStorage.removeItem(refreshKey);
				accessToken = null;
				updateLogoutButton();
				return requestSession("DELETE").then(function() {
					window.location.reload();
					return false;
				}).catch(function() { return false; });
			}
			throw status;
		}).catch(function() {
			if (!signingOut && localStorage.getItem(refreshKey) === refreshToken) {
				refreshTimer = setTimeout(function() {
					refresh().then(reloadAfterRestore);
				}, 10000);
			}
			return false;
		}).finally(function() {
			refreshing = null;
		});
		return refreshing;
	};

	function hasRestToken(url) {
		var target = new URL(url, window.location.href);
		return accessToken && target.origin === window.location.origin && target.pathname.startsWith("/rest/");
	}

	function tokenHeaderValue() {
		if (!accessToken) {
			return "";
		}
		return tokenHeader === "Authorization" ? "Bearer " + accessToken : accessToken;
	}

	function authorizationHeaders(url) {
		return hasRestToken(url) ? { [tokenHeader]: tokenHeaderValue() } : {};
	}

	function openEventSource(url) {
		if (hasRestToken(url)) {
			return new window.EventSourcePolyfill(url, {
				headers: {
					// The polyfill reads the headers again on each connection attempt.
					get [tokenHeader]() {
						return tokenHeaderValue();
					}
				}
			});
		}
		return new EventSource(url);
	}

	function finishLogin(callback) {
		var code = new URLSearchParams(window.location.search).get("code"),
			redirectUri = callback.getAttribute("data-redirect-uri");
		window.history.replaceState(null, "", authPath);
		requestToken({
			grant_type: "authorization_code",
			client_id: redirectUri,
			redirect_uri: redirectUri,
			code: code,
			code_verifier: callback.getAttribute("data-verifier")
		}).then(function(data) {
			return installToken(data, null);
		}).then(function() {
			var requested = new URL(sessionStorage.getItem(returnKey) || appPath, window.location.origin);
			sessionStorage.removeItem(returnKey);
			var valid = requested.origin === window.location.origin &&
				(requested.pathname === appPath || requested.pathname === appPath + "/settings");
			window.location.replace(valid ? requested.href : appPath);
		}).catch(function() {
			document.getElementById("basic-login-pending").hidden = true;
			document.getElementById("basic-login-failed").hidden = false;
		});
	}

	function logout(button) {
		button.disabled = true;
		signingOut = true;
		var refreshToken = localStorage.getItem(refreshKey);
		(refreshing || Promise.resolve()).then(function() {
			clearTimeout(refreshTimer);
			return fetch("/rest/auth/logout", {
				method: "POST",
				headers: authorizationHeaders("/rest/auth/logout"),
				body: new URLSearchParams({ refresh_token: refreshToken }),
				redirect: "error"
			}).then(function(response) {
				return response.status === 404 ? response : checked(response);
			});
		}).then(function() {
			return requestSession("DELETE");
		}).then(function() {
			localStorage.removeItem(refreshKey);
			window.location.replace(appPath);
		}).catch(function() {
			signingOut = false;
			refresh();
			button.disabled = false;
			document.getElementById("basic-logout-failed").hidden = false;
		});
	}

	var ready = window.location.pathname === authPath ? Promise.resolve(false) : refresh();
	window.openhabBasicAuth = { ready: ready, authorizationHeaders: authorizationHeaders, openEventSource: openEventSource };

	document.addEventListener("DOMContentLoaded", function() {
		var callback = document.getElementById("basic-login-callback"),
			login = document.getElementById("basic-login"),
			logoutButton = document.getElementById("basic-logout");
		if (callback) {
			finishLogin(callback);
			return;
		}
		if (login) {
			login.addEventListener("click", function() {
				sessionStorage.setItem(returnKey, window.location.pathname + window.location.search);
			});
			ready.then(reloadAfterRestore);
		} else {
			sessionStorage.removeItem(retryKey);
		}
		if (logoutButton) {
			logoutButton.addEventListener("click", function() { logout(logoutButton); });
			updateLogoutButton();
		}
	});

	window.addEventListener("storage", function(event) {
		if (event.key === refreshKey && window.location.pathname !== authPath) {
			window.location.reload();
		}
	});
})();
