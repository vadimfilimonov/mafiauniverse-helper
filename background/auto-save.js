const AUTO_SAVE_ALARM = "mafiauniverse-auto-save";
const AUTO_SAVE_INTERVAL_MINUTES = 5;
const AUTO_SAVE_SETTING = "autoSaveEnabled";
const GAME_EDIT_URL = "https://mafiauniverse.org/Games/Edit";
const GAME_EDIT_URL_PATTERN = `${GAME_EDIT_URL}*`;
const AUTO_SAVE_ERROR = "[mafiauniverse-helper] Auto-save failed";

// NOTE: Serialize timer updates across extension startup and rapid setting changes.
let alarmUpdate = Promise.resolve();
const reloadingGameTabIds = new Set();

function updateAutoSaveAlarm() {
  alarmUpdate = alarmUpdate
    .then(async () => {
      const settings = await chrome.storage.local.get(AUTO_SAVE_SETTING);
      if (settings[AUTO_SAVE_SETTING] === false) {
        await chrome.alarms.clear(AUTO_SAVE_ALARM);
        return;
      }

      const alarm = await chrome.alarms.get(AUTO_SAVE_ALARM);
      if (alarm?.periodInMinutes === AUTO_SAVE_INTERVAL_MINUTES) {
        return;
      }

      await chrome.alarms.create(AUTO_SAVE_ALARM, {
        delayInMinutes: AUTO_SAVE_INTERVAL_MINUTES,
        periodInMinutes: AUTO_SAVE_INTERVAL_MINUTES,
      });
    })
    .catch((error) => {
      console.error(AUTO_SAVE_ERROR, error);
    });
}

async function autoSaveTab(tab) {
  const canAutoSave = tab.id !== undefined && !tab.discarded;

  if (!canAutoSave) {
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [AUTO_SAVE_SETTING],
      func: async (setting) => {
        const SAVE_BUTTON_NOT_FOUND = "[mafiauniverse-helper] SaveGameButton not found";
        const settings = await chrome.storage.local.get(setting);
        if (settings[setting] === false) {
          return;
        }

        const gameEndedCheckbox = document.getElementById("Ended");
        const shouldMarkGameAsEnded =
          gameEndedCheckbox instanceof HTMLInputElement &&
          gameEndedCheckbox.type === "checkbox" &&
          !gameEndedCheckbox.checked;

        if (shouldMarkGameAsEnded) {
          gameEndedCheckbox.click();
        }

        const button = document.getElementById("SaveGameButton");
        const saveButtonIsMissing = button === null;

        if (saveButtonIsMissing) {
          console.warn(SAVE_BUTTON_NOT_FOUND);
          return;
        }

        button.click();
      },
    });
  } catch (error) {
    console.error(AUTO_SAVE_ERROR, error);
  }
}

async function handleAutoSave() {
  try {
    const tabs = await chrome.tabs.query({ url: GAME_EDIT_URL_PATTERN });
    await Promise.all(tabs.map(autoSaveTab));
  } catch (error) {
    console.error(AUTO_SAVE_ERROR, error);
  }
}

chrome.runtime.onInstalled.addListener(updateAutoSaveAlarm);
chrome.runtime.onStartup.addListener(updateAutoSaveAlarm);
chrome.storage.local.onChanged.addListener((changes) => {
  if (Object.hasOwn(changes, AUTO_SAVE_SETTING)) {
    updateAutoSaveAlarm();
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_SAVE_ALARM) {
    void handleAutoSave();
  }
});

chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) {
    return;
  }
  const isPageReloaded = details.transitionType === "reload";
  const isGameEditPage = details.url.startsWith(GAME_EDIT_URL);

  if (isPageReloaded && isGameEditPage) {
    reloadingGameTabIds.add(details.tabId);
  } else {
    reloadingGameTabIds.delete(details.tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  reloadingGameTabIds.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const isGameEditPageFullyLoaded =
    changeInfo.status === "complete" &&
    tab.url?.startsWith(GAME_EDIT_URL);
  const shouldAutoSaveAfterReload =
    isGameEditPageFullyLoaded && reloadingGameTabIds.delete(tabId);

  if (shouldAutoSaveAfterReload) {
    void autoSaveTab(tab);
  }
});

updateAutoSaveAlarm();
