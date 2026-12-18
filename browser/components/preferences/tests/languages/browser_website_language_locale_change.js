/* Any copyright is dedicated to the Public Domain.
 * https://creativecommons.org/publicdomain/zero/1.0/ */

// When intl.accept_languages is left at its default, the effective website
// languages are derived from the app locale. Switching the browser language
// must update the website language list and picker without reloading the
// preferences page.

AddonTestUtils.initMochitest(this);

const ACCEPT_LANGUAGES_PREF = "intl.accept_languages";

function getListedWebsiteLanguages(win) {
  let boxGroup = getSettingControl("websiteLanguageWrapper", win).controlEl;
  return Array.from(
    boxGroup.querySelectorAll("moz-button[action='remove']"),
    button => button.getAttribute("locale")
  );
}

function getPickerOption(win, code) {
  let picker = getSettingControl("websiteLanguagePicker", win).controlEl;
  return picker.querySelector(`moz-option[value='${code}']`);
}

add_task(async function test_default_accept_languages_follow_locale_change() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["intl.multilingual.enabled", true],
      ["intl.multilingual.downloadEnabled", false],
      ["intl.multilingual.liveReload", true],
      ["intl.multilingual.liveReloadBidirectional", true],
      ["intl.locale.requested", "en-US"],
      ["extensions.langpacks.signatures.required", false],
    ],
    clear: [[ACCEPT_LANGUAGES_PREF]],
  });

  let addon = await installLangpack("fr");
  let doc = await openLanguagesPrefs();
  let tab = gBrowser.selectedTab;
  registerCleanupFunction(async () => {
    BrowserTestUtils.removeTab(tab);
    await SpecialPowers.popPrefEnv();
    await addon.uninstall();
  });
  let win = doc.defaultView;
  await waitForLanguageUI(doc);
  await settingControlRenders("websiteLanguageWrapper", win);
  await settingControlRenders("websiteLanguagePicker", win);

  let initialLanguages = Services.locale.acceptLanguages;
  ok(
    !initialLanguages.includes("fr"),
    "fr is not a default website language for en-US"
  );
  Assert.deepEqual(
    getListedWebsiteLanguages(win),
    initialLanguages,
    "Website languages initially match the en-US defaults"
  );
  ok(!getPickerOption(win, "fr").hidden, "fr is initially offered to add");

  await changeAppLocale(doc, "fr");
  await TestUtils.waitForCondition(
    () => Services.locale.appLocale == "fr",
    "The fr locale is applied with live reload"
  );

  let frLanguages = Services.locale.acceptLanguages;
  ok(frLanguages.includes("fr"), "fr is a default website language for fr");
  ok(
    !Services.prefs.prefHasUserValue(ACCEPT_LANGUAGES_PREF),
    "intl.accept_languages is still at its default value"
  );

  await TestUtils.waitForCondition(
    () =>
      JSON.stringify(getListedWebsiteLanguages(win)) ==
      JSON.stringify(frLanguages),
    "Website language list updates to the fr defaults"
  );
  await TestUtils.waitForCondition(
    () => getPickerOption(win, "fr").hidden,
    "fr is no longer offered to add once it is a default"
  );
});
