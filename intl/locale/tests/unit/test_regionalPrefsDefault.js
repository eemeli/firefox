/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF = "intl.regional_prefs.use_os_locales";

const osprefs = Cc["@mozilla.org/intl/ospreferences;1"].getService(
  Ci.mozIOSPreferences
);
const osLocale = osprefs.regionalPrefsLocales[0];
const osLanguage = new Intl.Locale(osLocale).language;

function checkPref(appLocale, unset) {
  Services.prefs.clearUserPref(PREF);
  Assert.equal(
    Services.locale.regionalPrefsLocale,
    unset,
    `Without a user value, regionalPrefsLocale is ${unset}`
  );

  Services.prefs.setBoolPref(PREF, true);
  Assert.equal(
    Services.locale.regionalPrefsLocale,
    osLocale,
    "A true user value always uses the OS locale"
  );

  Services.prefs.setBoolPref(PREF, false);
  Assert.ok(Services.prefs.prefHasUserValue(PREF), "An explicit false is kept");
  Assert.equal(
    Services.locale.regionalPrefsLocale,
    appLocale,
    "A false user value never uses the OS locale"
  );

  Services.prefs.clearUserPref(PREF);
}

add_task(function test_app_locale_language_matches_os() {
  let region = osLocale.endsWith("-GB") ? "AU" : "GB";
  let appLocale = `${osLanguage}-${region}`;
  Services.locale.availableLocales = [appLocale];
  Services.locale.requestedLocales = [appLocale];
  checkPref(appLocale, osLocale);
});

add_task(function test_app_locale_language_differs_from_os() {
  let appLocale = osLanguage == "de" ? "fr" : "de";
  Services.locale.availableLocales = [appLocale];
  Services.locale.requestedLocales = [appLocale];
  checkPref(appLocale, appLocale);
});
