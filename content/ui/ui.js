const SAVE_HISTORY_HEADING = "История сохранения";

// The save history block has no stable ID, so locate it by its heading.
function hideSaveHistory() {
  const headings = document.querySelectorAll("h5");
  const heading = Array.from(headings).find(
    (element) => element.textContent.trim() === SAVE_HISTORY_HEADING,
  );

  const saveHistorySection = heading?.parentElement;
  const saveHistoryEntries = saveHistorySection?.nextElementSibling;
  if (!saveHistorySection || !saveHistoryEntries) {
    return;
  }

  saveHistorySection.style.setProperty("display", "none", "important");
  saveHistoryEntries.style.setProperty("display", "none", "important");
}

hideSaveHistory();
