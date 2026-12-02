// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { setLanguage } from "../i18n";
import { TOOLBAR_SIZE, Toolbar } from "./Toolbar";
import { INITIAL_EDITOR } from "./editor";

afterEach(() => setLanguage("en"));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("is as wide as 14 buttons, the style button, three separators and their gaps", () => {
  // 4 + 14 × 28 + 46 + 3 × 7 + 17 × 2 + 4: colour and size moved into the popover.
  expect(TOOLBAR_SIZE).toEqual({ width: 501, height: 36 });
});

it("shows custom tooltips for every tool, including disabled actions, without changing clicks", () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const send = vi.fn();
  const onExport = vi.fn();
  act(() =>
    root.render(
      <Toolbar
        position={{ x: 0, y: 0 }}
        mode="capture"
        tool="select"
        style={INITIAL_EDITOR.annotate.style}
        controls={{ color: true, size: true }}
        canUndo={false}
        canRedo={false}
        canDelete={false}
        canExport={true}
        keys={{ undo: "⌘Z", redo: "⇧⌘Z", copy: "⌘C", save: "⌘S" }}
        send={send}
        onExport={onExport}
        onCaptureDelayed={vi.fn()}
        onRecord={vi.fn()}
      />,
    ),
  );
  try {
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
    for (const button of container.querySelectorAll("button")) {
      const anchor = button.parentElement;
      if (!anchor) throw new Error("Missing tooltip anchor");
      act(() => anchor.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })));
      const tooltip = container.querySelector('[role="tooltip"]');
      expect(tooltip?.textContent).toBe(button.getAttribute("aria-label"));
      expect(button.getAttribute("aria-describedby")).toBe(tooltip?.id);
      expect(button.hasAttribute("title")).toBe(false);
      act(() => anchor.dispatchEvent(new PointerEvent("pointerout", { bubbles: true })));
      expect(container.querySelector('[role="tooltip"]')).toBeNull();
    }
    const text = container.querySelector<HTMLButtonElement>('button[aria-label="Text"]');
    act(() => text?.focus());
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe("Text");
    act(() => text?.blur());
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
    act(() => text?.click());
    expect(send).toHaveBeenCalledWith({ type: "setTool", tool: "text" });
    const copy = container.querySelector<HTMLButtonElement>('button[aria-label^="Copy"]');
    act(() =>
      copy?.parentElement?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true })),
    );
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe("Copy to clipboard (⌘C)");
    act(() => copy?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
    act(() => copy?.click());
    expect(onExport).toHaveBeenCalledWith("copy");
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it("offers a five-second recapture, warns about annotations and disables it during export", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const onCaptureDelayed = vi.fn();
  const render = (canExport: boolean) =>
    act(() =>
      root.render(
        <Toolbar
          position={{ x: 0, y: 0 }}
          mode="capture"
          tool="select"
          style={INITIAL_EDITOR.annotate.style}
          controls={{ color: true, size: true }}
          canUndo={false}
          canRedo={false}
          canDelete={false}
          canExport={canExport}
          keys={{ undo: "", redo: "", copy: "", save: "" }}
          send={vi.fn()}
          onExport={vi.fn()}
          onCaptureDelayed={onCaptureDelayed}
          onRecord={vi.fn()}
        />,
      ),
    );
  try {
    render(true);
    const timer = container.querySelector<HTMLButtonElement>('button[aria-label*="5 seconds"]');
    expect(timer?.getAttribute("aria-label")).toContain("clears annotations");
    act(() => timer?.click());
    expect(onCaptureDelayed).toHaveBeenCalledOnce();
    render(false);
    expect(timer?.disabled).toBe(true);
    act(() => timer?.click());
    expect(onCaptureDelayed).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
  }
});

it("offers fill, blur and highlight, and dims the style buttons they do not use", () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const send = vi.fn();
  const render = (controls: { color: boolean; size: boolean }) =>
    act(() =>
      root.render(
        <Toolbar
          position={{ x: 0, y: 0 }}
          mode="capture"
          tool="blur"
          style={INITIAL_EDITOR.annotate.style}
          controls={controls}
          canUndo={false}
          canRedo={false}
          canDelete={false}
          canExport={true}
          keys={{ undo: "", redo: "", copy: "", save: "" }}
          send={send}
          onExport={vi.fn()}
          onCaptureDelayed={vi.fn()}
          onRecord={vi.fn()}
        />,
      ),
    );
  const swatches = () => [
    ...container.querySelectorAll<HTMLButtonElement>('[aria-label^="Color #"]'),
  ];
  const sizes = () => [...container.querySelectorAll<HTMLButtonElement>('[aria-label*="stroke"]')];
  const styleButton = () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="Color and size"]');
  try {
    render({ color: false, size: false });
    for (const label of ["Fill", "Blur", "Highlight"]) {
      expect(container.querySelector(`button[aria-label^="${label}"]`)).not.toBeNull();
    }
    expect(
      container.querySelector('button[aria-label^="Blur"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
    // Blur uses neither colour nor size: the style button is dimmed and opens nothing.
    expect(styleButton()?.disabled).toBe(true);
    act(() => styleButton()?.click());
    expect(swatches()).toHaveLength(0);
    // No button is ever removed, so the toolbar keeps the width the overlay places it with.
    const count = container.querySelectorAll(".toolbar > * > button").length;
    render({ color: true, size: false });
    expect(styleButton()?.disabled).toBe(false);
    // Fill and Highlight ignore the size: its dot on the button is dimmed like the size buttons.
    expect(styleButton()?.querySelector<HTMLElement>(".toolbar-size")?.style.opacity).toBe("0.35");
    expect(container.querySelectorAll(".toolbar > * > button").length).toBe(count);
    act(() => styleButton()?.click());
    expect(swatches().length).toBeGreaterThan(0);
    expect(swatches().every((b) => !b.disabled)).toBe(true);
    expect(sizes()).toHaveLength(3);
    expect(sizes().every((b) => b.disabled)).toBe(true);
    const highlight = container.querySelector<HTMLButtonElement>('button[aria-label="Highlight"]');
    act(() => {
      highlight?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      highlight?.click();
    });
    expect(send).toHaveBeenCalledWith({ type: "setTool", tool: "highlight" });
    // Any other press closes the popover.
    expect(swatches()).toHaveLength(0);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it("keeps colour and size in a popover that a choice, Escape or a press elsewhere closes", () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const send = vi.fn();
  // Stands in for the overlay's own Escape handler, which cancels the capture.
  const overlayKeys = vi.fn();
  window.addEventListener("keydown", overlayKeys);
  act(() =>
    root.render(
      <Toolbar
        position={{ x: 0, y: 0 }}
        mode="capture"
        tool="arrow"
        style={{ color: "#ff3b30", size: 1 }}
        controls={{ color: true, size: true }}
        canUndo={false}
        canRedo={false}
        canDelete={false}
        canExport={true}
        keys={{ undo: "", redo: "", copy: "", save: "" }}
        send={send}
        onExport={vi.fn()}
        onCaptureDelayed={vi.fn()}
        onRecord={vi.fn()}
      />,
    ),
  );
  const styleButton = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Color and size"]',
  );
  const popover = () => container.querySelector('[role="group"]');
  const open = () => act(() => styleButton?.click());
  try {
    // Closed, the button shows both the colour and the size (medium: an 8 px dot).
    const swatch = styleButton?.querySelector<HTMLElement>(".toolbar-swatch");
    const dot = styleButton?.querySelector<HTMLElement>(".toolbar-size");
    expect(swatch?.style.background).toContain("#ff3b30");
    expect(dot?.dataset.size).toBe("1");
    expect(dot?.style.width).toBe("8px");
    expect(styleButton?.getAttribute("aria-haspopup")).toBe("true");
    expect(styleButton?.getAttribute("aria-expanded")).toBe("false");
    expect(popover()).toBeNull();

    open();
    expect(styleButton?.getAttribute("aria-expanded")).toBe("true");
    expect(popover()?.getAttribute("aria-label")).toBe("Color and size");
    expect(
      popover()?.querySelector('button[aria-label="Color #ff3b30"]')?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      popover()
        ?.querySelector('button[aria-label="Medium stroke and text"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    act(() => popover()?.querySelector<HTMLButtonElement>('[aria-label="Color #0a84ff"]')?.click());
    expect(send).toHaveBeenCalledWith({ type: "setColor", color: "#0a84ff" });
    expect(popover()).toBeNull();

    open();
    act(() =>
      popover()?.querySelector<HTMLButtonElement>('[aria-label="Large stroke and text"]')?.click(),
    );
    expect(send).toHaveBeenCalledWith({ type: "setSize", size: 2 });
    expect(popover()).toBeNull();

    // The style button toggles it.
    open();
    act(() => styleButton?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    open();
    expect(popover()).toBeNull();

    // Escape closes only the popover; the overlay does not see it and keeps the capture.
    open();
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(popover()).toBeNull();
    expect(overlayKeys).not.toHaveBeenCalled();
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(overlayKeys).toHaveBeenCalledOnce();

    // A press on the screen closes it.
    open();
    act(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    expect(popover()).toBeNull();
  } finally {
    window.removeEventListener("keydown", overlayKeys);
    act(() => root.unmount());
    container.remove();
  }
});

it("offers recording in the capture toolbar and alone in the record-only toolbar", () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const onRecord = vi.fn();
  const render = (mode: "capture" | "record", canExport = true) =>
    act(() =>
      root.render(
        <Toolbar
          position={{ x: 0, y: 0 }}
          mode={mode}
          tool="select"
          style={INITIAL_EDITOR.annotate.style}
          controls={{ color: true, size: true }}
          canUndo={false}
          canRedo={false}
          canDelete={false}
          canExport={canExport}
          keys={{ undo: "", redo: "", copy: "", save: "" }}
          send={vi.fn()}
          onExport={vi.fn()}
          onCaptureDelayed={vi.fn()}
          onRecord={onRecord}
        />,
      ),
    );
  try {
    render("capture");
    const record = container.querySelector<HTMLButtonElement>('button[aria-label^="Record"]');
    expect(record?.getAttribute("aria-label")).toContain("annotations are not recorded");
    act(() => record?.click());
    expect(onRecord).toHaveBeenCalledOnce();

    // Choosing a region to record needs no annotation tools: just the labelled button.
    render("record");
    const buttons = container.querySelectorAll("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.textContent).toBe("Record");
    act(() => buttons[0]?.click());
    expect(onRecord).toHaveBeenCalledTimes(2);

    // Disabled while another action (a recording starting) runs, so it cannot start twice.
    render("record", false);
    expect(container.querySelector("button")?.disabled).toBe(true);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it("shows Turkish labels and tooltips with the shortcut keys in place", () => {
  setLanguage("tr");
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <Toolbar
        position={{ x: 0, y: 0 }}
        mode="capture"
        tool="select"
        style={INITIAL_EDITOR.annotate.style}
        controls={{ color: true, size: true }}
        canUndo={true}
        canRedo={false}
        canDelete={false}
        canExport={true}
        keys={{ undo: "⌘Z", redo: "⇧⌘Z", copy: "⌘C veya Enter", save: "⌘S" }}
        send={vi.fn()}
        onExport={vi.fn()}
        onCaptureDelayed={vi.fn()}
        onRecord={vi.fn()}
      />,
    ),
  );
  try {
    const labels = [...container.querySelectorAll("button")].map((b) =>
      b.getAttribute("aria-label"),
    );
    expect(labels).toContain("Dikdörtgen");
    expect(labels).toContain("Geri Al (⌘Z)");
    expect(labels).toContain("Panoya kopyala (⌘C veya Enter)");
    expect(labels).toContain("Renk ve boyut");
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
