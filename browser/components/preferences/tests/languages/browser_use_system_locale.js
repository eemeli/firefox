/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

// Tests for the "use your operating system settings" checkbox
// in the browser language section.

AddonTestUtils.initMochitest(this);

const { MockRegistrar } = ChromeUtils.importESModule(
  "resource://testing-common/MockRegistrar.sys.mjs"
);

const PREF = "intl.regional_prefs.use_os_locales";
const OS_PREFS_CONTRACT = "@mozilla.org/intl/ospreferences;1";

let gMockCid = null;

/**
 * Makes the preferences page see locale as the OS regional preferences locale.
 *
 * @param {string} locale BCP-47 locale tag.
 */
function mockOSLocale(locale) {
  unmockOSLocale();
  let real = Cc[OS_PREFS_CONTRACT].getService(Ci.mozIOSPreferences);
  let qi = ChromeUtils.generateQI(["mozIOSPreferences"]);
  // The proxy target is a plain object, as a proxy for the XPCOM wrapper
  // can't report a different QueryInterface.
  let mock = new Proxy(
    {},
    {
      get(target, prop) {
        if (prop == "regionalPrefsLocales") {
          return [locale];
        }
        if (prop == "QueryInterface") {
          return qi;
        }
        let value = real[prop];
        return typeof value == "function" ? value.bind(real) : value;
      },
    }
  );
  gMockCid = MockRegistrar.register(OS_PREFS_CONTRACT, mock);
}

function unmockOSLocale() {
  if (gMockCid) {
    MockRegistrar.unregister(gMockCid);
    gMockCid = null;
  }
}

registerCleanupFunction(() => {
  unmockOSLocale();
  Services.prefs.clearUserPref(PREF);
});

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["intl.multilingual.enabled", true],
      ["intl.multilingual.downloadEnabled", false],
      ["intl.multilingual.liveReload", false],
      ["intl.multilingual.liveReloadBidirectional", false],
      ["intl.locale.requested", "en-US"],
      ["extensions.langpacks.signatures.required", false],
    ],
  });
});

/**
 * @param {string} osLocale The OS locale to pretend to have.
 * @returns {Promise<Window>} The preferences window.
 */
async function openWithOSLocale(osLocale) {
  Services.prefs.clearUserPref(PREF);
  mockOSLocale(osLocale);
  let doc = await openLanguagesPrefs();
  await waitForLanguageUI(doc);
  await settingControlRenders("useSystemLocale", doc.defaultView);
  return doc.defaultView;
}

function closePane() {
  BrowserTestUtils.removeTab(gBrowser.selectedTab);
  unmockOSLocale();
}

/**
 * @param {Window} win
 * @returns {MozCheckbox}
 */
function getCheckbox(win) {
  return getSettingControl("useSystemLocale", win).controlEl;
}

add_task(async function testVisibility() {
  for (let [osLocale, visible] of [
    ["en-GB", true],
    ["de-DE", true],
    ["en-US", false],
  ]) {
    let win = await openWithOSLocale(osLocale);
    is(
      getSettingControl("useSystemLocale", win).hidden,
      !visible,
      `Checkbox visibility with ${osLocale} OS and en-US browser`
    );
    closePane();
  }
});

add_task(async function testAutomaticValue() {
  for (let [osLocale, checked] of [
    ["en-GB", true],
    ["de-DE", false],
  ]) {
    let win = await openWithOSLocale(osLocale);
    is(
      getCheckbox(win).checked,
      checked,
      `Checkbox state with ${osLocale} OS and en-US browser`
    );
    ok(!Services.prefs.prefHasUserValue(PREF), "The pref has no user value");
    closePane();
  }
});

add_task(async function testExplicitChoicesAreKept() {
  let win = await openWithOSLocale("en-GB");

  await updateCheckBoxElement(getCheckbox(win), false);
  ok(Services.prefs.prefHasUserValue(PREF), "Unticking stores a user value");
  is(Services.prefs.getBoolPref(PREF), false, "The stored value is false");
  closePane();

  mockOSLocale("en-GB");
  await openLanguagesPrefs();
  win = gBrowser.selectedBrowser.contentWindow;
  await settingControlRenders("useSystemLocale", win);
  is(getCheckbox(win).checked, false, "An explicit false is shown unticked");

  await updateCheckBoxElement(getCheckbox(win), true);
  ok(Services.prefs.prefHasUserValue(PREF), "Ticking stores a user value");
  is(Services.prefs.getBoolPref(PREF), true, "The stored value is true");
  closePane();
});

add_task(async function testLanguageChangeResetsChoice() {
  let addons = await installLangpacks(["en-CA", "fr"]);
  let win = await openWithOSLocale("en-GB");
  let doc = win.document;

  await updateCheckBoxElement(getCheckbox(win), false);
  ok(Services.prefs.prefHasUserValue(PREF), "An explicit false is stored");

  await changeAppLocale(doc, "en-CA");
  await waitForRestartMessage(doc);
  ok(
    Services.prefs.prefHasUserValue(PREF),
    "The choice is kept when the language stays the same"
  );
  is(getCheckbox(win).checked, false, "The checkbox is still unticked");

  await changeAppLocale(doc, "fr");
  ok(
    !Services.prefs.prefHasUserValue(PREF),
    "The choice is cleared when the language changes"
  );
  is(
    getSettingControl("useSystemLocale", win).hidden,
    false,
    "The checkbox is still visible"
  );
  is(
    getCheckbox(win).checked,
    false,
    "The checkbox shows the automatic value for the pending locale"
  );

  await changeAppLocale(doc, "en-US");
  assertRestartMessageHidden(doc);
  is(
    getCheckbox(win).checked,
    true,
    "The checkbox shows the automatic value for the current locale"
  );
  ok(!Services.prefs.prefHasUserValue(PREF), "The pref still has no value");

  await Promise.all(addons.map(addon => addon.uninstall()));
  closePane();
});

add_task(async function testVisibilityFollowsPendingLocale() {
  let addons = await installLangpacks(["fr-FR"]);
  let win = await openWithOSLocale("fr-FR");
  let doc = win.document;
  is(
    getSettingControl("useSystemLocale", win).hidden,
    false,
    "The checkbox is visible while the locales differ"
  );

  await changeAppLocale(doc, "fr-FR");
  await waitForRestartMessage(doc);
  await BrowserTestUtils.waitForMutationCondition(
    getSettingControl("useSystemLocale", win),
    { attributes: true, attributeFilter: ["hidden"] },
    () => getSettingControl("useSystemLocale", win).hidden
  );
  ok(true, "The checkbox is hidden when the pending locale is the OS locale");

  await changeAppLocale(doc, "en-US");
  await waitForSettingVisible("useSystemLocale", win);
  ok(true, "The checkbox is visible again after going back");

  await Promise.all(addons.map(addon => addon.uninstall()));
  closePane();
});
