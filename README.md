# Core Tunnel Control - Alfred Workflow

> Control your Core Tunnel SSH tunnels directly from Alfred: list, search, connect, disconnect, toggle - instantly from your keyboard.

An unofficial, lightweight Alfred workflow for **[Core Tunnel](https://codinn.com/tunnel/)**.

---

## ✨ Features

- 🔍 Search tunnels by name (live filtering)
- 🟢 Visual status (connected / disconnected)
- ↵ Toggle tunnel state with Enter
- ⚡ Fast (no background daemon, minimal overhead)
- 🧩 Works with tunnel names containing special characters
- 🖼 Custom icons for connection state
- 🛠 Debug logging support

---

## 📸 Screenshot

![Screenshot](./screenshot.png)

---

## 🚀 Usage

Open Alfred and type the workflow keyword (default):

```
corectl
```

You'll see a list of all configured tunnels.
`↵ Enter` Toggle tunnel (connect ↔ disconnect).
Type while list is open Filter tunnels by name

Example:

    🟢 Jumphost socks      Connected  ↵ disconnect
    ⚪ Dev tunnel          Disconnected  ↵ connect

---

## ⚙️ Configuration

All configuration is done inside Alfred.

### 🔑 Change keyword

Alfred Preferences → Workflows → select **Core Tunnel Control** → edit the Script Filter keyword. Default keyword: `corectl`.

### 🪵 Log level

The workflow supports internal logging for debugging. Debug output appears in Alfred's workflow debugger.

---

## 📦 Installation

1.  Download the `.alfredworkflow` file from **Releases**
2.  Double-click it
3.  Alfred will import the workflow automatically

---

## 🛠 Requirements

- macOS (tested on MacOS 26)
- Alfred 4+ (Alfred 5 recommended)
- Core Tunnel app installed

---

## ⚠️ Disclaimer

This project is **not affiliated with or endorsed by the Core Tunnel developer**.

The Core Tunnel icon remains the property of its original author and is used here only to indicate integration. This project is non-commercial and open-source.

---

## Technical note: why both JavaScript (JXA) and AppleScript are used

This workflow is implemented primarily in JavaScript for Automation (JXA) for structure, maintainability, and easier logic.

However, interactions with the Core Tunnel app itself (listing tunnels, connecting, disconnecting) are performed by invoking AppleScript via osascript.

This is intentional.

Although Core Tunnel exposes an AppleScript dictionary, its scripting interface does not behave reliably when called directly from JXA’s Application("Core Tunnel") API (e.g. some object specifiers fail with "Message not understood" errors).
The same commands work consistently when executed as plain AppleScript.

For this reason, the workflow uses a hybrid approach:

- JXA for program structure, parsing, filtering, logging, and Alfred integration
- AppleScript (via osascript) for direct communication with the Core Tunnel application

This keeps the implementation both robust and maintainable.

---

## 📄 License

MIT License - free to use, modify, and distribute.

---

## 💬 Feedback & Contributions

Issues and pull requests are welcome.
If you encounter a bug or have an idea for improvement, feel free to open an issue.
