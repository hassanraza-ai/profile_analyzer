import React, { useState } from "react";
import { Check, RotateCcw, Sun, Moon, Monitor, Coffee } from "lucide-react";
const themes = { Light: Sun, Dark: Moon, Paper: Coffee, System: Monitor };
const colors = {
  Emerald: ["#007d60", "#008565", "#09a47b", "#4edbb2"],
  Ocean: ["#1761bb", "#1667cc", "#297dee", "#73baff"],
  Violet: ["#6d46c7", "#7350cd", "#8b61ed", "#b8a0ff"],
  Rose: ["#b32c69", "#bd306b", "#d84788", "#ff94bb"],
  Amber: ["#955109", "#ac5608", "#d47b10", "#ffba63"],
  Slate: ["#465974", "#475a74", "#5f7894", "#b1c7e0"],
};
const key = "profile-analyzer.appearance";
const defaults = { theme: "Light", accent: "Emerald" };
const scheme = window.matchMedia("(prefers-color-scheme: dark)");
function read() {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    if (v && Object.hasOwn(themes, v.theme) && Object.hasOwn(colors, v.accent))
      return v;
  } catch {}
  return defaults;
}
let value = read();
function apply() {
  const root = document.documentElement;
  const mode =
    value.theme === "System"
      ? scheme.matches
        ? "Dark"
        : "Light"
      : value.theme;
  root.dataset.theme = mode;
  const [ink, action, plot, light] = colors[value.accent];
  root.style.setProperty("--accent", mode === "Dark" ? light : ink);
  root.style.setProperty("--action", action);
  root.style.setProperty("--plot", mode === "Dark" ? light : plot);
}
apply();
scheme.addEventListener("change", apply);
export function Appearance({ close }) {
  const [current, setCurrent] = useState(value);
  const [stored, setStored] = useState(true);
  function update(change) {
    value = { ...value, ...change };
    setCurrent(value);
    apply();
    try {
      localStorage.setItem(key, JSON.stringify(value));
      setStored(true);
    } catch {
      setStored(false);
    }
  }
  return (
    <section className="appearance">
      <h2>Appearance</h2>
      <p>
        {stored
          ? "Changes are saved in this browser."
          : "Browser storage is unavailable. Changes last until refresh."}
      </p>
      <h3>Theme</h3>
      <div className="modes">
        {Object.entries(themes).map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={current.theme === name}
            onClick={() => update({ theme: name })}
          >
            <span className={"preview " + name}>
              <i />
              <i />
              <i />
            </span>
            <span>
              <Icon size={15} />
              {name}
            </span>
          </button>
        ))}
      </div>
      <h3>Accent color</h3>
      <div className="swatches">
        {Object.entries(colors).map(([name, palette]) => (
          <button
            key={name}
            aria-pressed={current.accent === name}
            onClick={() => update({ accent: name })}
          >
            <span style={{ background: palette[1] }}>
              {current.accent === name && <Check size={15} />}
            </span>
            {name}
          </button>
        ))}
      </div>
      <div className="sectionHead">
        <button className="link" onClick={() => update(defaults)}>
          <RotateCcw />
          Reset to default
        </button>
        <button className="btn primary" onClick={close}>
          Done
        </button>
      </div>
    </section>
  );
}
