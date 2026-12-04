/*eslint-env browser, es6 */

(function() {
	"use strict";

	var authPath = "/basicui/auth",
		appPath = "/basicui/app",
		refreshKey = "openhab.ui.basic:refreshToken",
		returnKey = "openhab.ui.basic:returnTo",
		retryKey = "openhab.ui.basic:sessionRestored",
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

	function requestSession(method, token) {
		return fetch(authPath, {
			method: method,
			headers: token ? { "X-OPENHAB-TOKEN": token } : {},
			redirect: "error"
		}).then(checked);
	}

	function installToken(data, previousRefreshToken) {
		if (signingOut || (previousRefreshToken !== null && localStorage.getItem(refreshKey) !== previousRefreshToken)) {
			return Promise.resolve(false);
		}
		return requestSession("POST", data.access_token).then(function() {
			if (previousRefreshToken !== null && localStorage.getItem(refreshKey) !== previousRefreshToken) {
				return false;
			}
			localStorage.setItem(refreshKey, data.refresh_token);
			accessToken = data.access_token;
			clearTimeout(refreshTimer);
			// Refresh before the token expires or the servlet session becomes idle.
			var refreshDelay = Math.min(20 * 60, data.expires_in - 60);
			refreshTimer = setTimeout(refresh, Math.max(1000, refreshDelay * 1000));
			return true;
		});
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
		}).catch(function(status) {
			if (signingOut || localStorage.getItem(refreshKey) !== refreshToken) {
				return false;
			}
			if (status === 400 || status === 401 || status === 403) {
				localStorage.removeItem(refreshKey);
				accessToken = null;
				return requestSession("DELETE").then(function() {
					window.location.reload();
					return false;
				}).catch(function() { return false; });
			}
			refreshTimer = setTimeout(refresh, 10000);
			return false;
		}).finally(function() {
			refreshing = null;
		});
		return refreshing;
	};

	function authorizationHeaders(url) {
		var target = new URL(url, window.location.href);
		if (accessToken && target.origin === window.location.origin && target.pathname.startsWith("/rest/")) {
			return { Authorization: "Bearer " + accessToken };
		}
		return {};
	}

	function openEventSource(url) {
		var headers = authorizationHeaders(url);
		return headers.Authorization ? new window.EventSourcePolyfill(url, { headers: headers }) : new EventSource(url);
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
			if (!sessionStorage.getItem(retryKey)) {
				ready.then(function(restored) {
					if (restored) {
						sessionStorage.setItem(retryKey, "true");
						window.location.reload();
					}
				});
			}
		} else {
			sessionStorage.removeItem(retryKey);
		}
		if (logoutButton) {
			ready.then(function() {
				if (accessToken && localStorage.getItem(refreshKey)) {
					logoutButton.hidden = false;
					logoutButton.addEventListener("click", function() { logout(logoutButton); });
				}
			});
		}
	});

	window.addEventListener("storage", function(event) {
		if (event.key === refreshKey && window.location.pathname !== authPath) {
			window.location.reload();
		}
	});
})();
