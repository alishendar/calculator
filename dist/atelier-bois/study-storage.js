"use strict";

const woodStudyStorage = (() => {
  const params = new URLSearchParams(location.search);
  if (params.get("embedded") === "1") document.documentElement.classList.add("embedded");
  const project = params.get("project");
  const study = params.get("study");
  const suffix = project && study ? ":" + encodeURIComponent(project) + ":" + encodeURIComponent(study) : "";
  return {
    getItem: key => localStorage.getItem(key + suffix),
    setItem: (key, value) => localStorage.setItem(key + suffix, value)
  };
})();
