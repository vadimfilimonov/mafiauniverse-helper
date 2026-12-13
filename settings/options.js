(() => {
  const SAVE_ERROR = "Could not save this setting.";
  const LOAD_ERROR = "Could not load the settings. Reload this page to try again.";
  const features = document.getElementById("features");
  const status = document.getElementById("status");
  const checkboxes = [...features.querySelectorAll('input[type="checkbox"]')];
  const storage = chrome.storage.local;
  const savedValues = new Map();

  function updateCheckbox(checkbox, value) {
    const enabled = value !== false;
    savedValues.set(checkbox.id, enabled);
    checkbox.checked = enabled;
  }

  storage.onChanged.addListener((changes) => {
    for (const checkbox of checkboxes) {
      if (Object.hasOwn(changes, checkbox.id)) {
        updateCheckbox(checkbox, changes[checkbox.id].newValue);
      }
    }
  });

  for (const checkbox of checkboxes) {
    checkbox.addEventListener("change", async () => {
      status.textContent = "";
      try {
        await storage.set({ [checkbox.id]: checkbox.checked });
      } catch {
        checkbox.checked = savedValues.get(checkbox.id);
        status.textContent = SAVE_ERROR;
      }
    });
  }

  storage.get(checkboxes.map(({ id }) => id))
    .then((settings) => {
      for (const checkbox of checkboxes) {
        if (!savedValues.has(checkbox.id)) {
          updateCheckbox(checkbox, settings[checkbox.id]);
        }
      }
      features.disabled = false;
    })
    .catch(() => {
      status.textContent = LOAD_ERROR;
    });
})();
