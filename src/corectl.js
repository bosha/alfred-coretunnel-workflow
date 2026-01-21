const listASQuery = `
  tell application "Core Tunnel"
    set itemsJSON to ""
    repeat with t in (every tunnel)
      set n to (name of t) as text
      set s to (state of t) as text

      set n to my jsonEscape(n)
      set s to my jsonEscape(s)

      if itemsJSON is not "" then set itemsJSON to itemsJSON & ","
      set itemsJSON to itemsJSON & "{\\"name\\":\\"" & n & "\\",\\"state\\":\\"" & s & "\\"}"
    end repeat
    return "[" & itemsJSON & "]"
  end tell

  on jsonEscape(x)
    set x to x as text
    set x to my replaceText("\\\\", "\\\\\\\\", x) -- \  -> \\
    set x to my replaceText("\\"", "\\\\\\"", x)   -- "  -> \"
    set x to my replaceText(linefeed, "\\\\n", x)
    set x to my replaceText(return, "\\\\r", x)
    set x to my replaceText(tab, "\\\\t", x)
    return x
  end jsonEscape

  on replaceText(find, repl, txt)
    set AppleScript's text item delimiters to find
    set parts to every text item of txt
    set AppleScript's text item delimiters to repl
    set txt to parts as text
    set AppleScript's text item delimiters to ""
    return txt
  end replaceText
`

// const actionASQuery = (action, tunnelName) => `
// tell application "Core Tunnel"
//   ${action} "${asASString(tunnelName)}"
// end tell
// `

const actionASQuery = `
on run argv
  set action to item 1 of argv
  set tunnelName to item 2 of argv

  tell application "Core Tunnel"
    if action is "connect" then
      connect tunnelName
    else if action is "disconnect" then
      disconnect tunnelName
    else
      error "unknown action: " & action
    end if
  end tell
end run
`

const usageText = `
Usage:
  corectl.js <command> [arguments]

Commands:
  list "<query>"           List tunnels configured in Core Tunnel application
  connect "<tunnel>"       Connect to a tunnel
  disconnect "<tunnel>"    Disconnect from a tunnel
  toggle "<tunnel>"        Toggle tunnel connection
  help                     Display this help and exit

Notes:
  List filtering doesn't support multiple words.
  Tunnel name must a single argument: if contains spaces, tunnel name must be inside quotes.
`

function clean(s) {
    return String(s == null ? "" : s).replace(/\r/g, "").trim();
}

class SimpleLogger { 
    logLevel = null

    constructor(logLevel = "debug") {
        this.logLevel = logLevel
    }

    error(msg) {
        // errors are always goes to stdout
        console.log(`[ERROR]: ${msg}`)
    }

    info(msg) {
        if (this.logLevel === "info" || this.logLevel === "debug") {
            console.log(`[INFO]: ${msg}`)
        }
    }

    debug(msg) {
        if (this.logLevel === "debug") {
            console.log(`[DEBUG]: ${msg}`)
        }
    }
}

class Tunnel {
    constructor(name, state, connected) {
        this.name = name;
        this.state = state;
        this.connected = connected
    }

    static fromJSON(json) {
        let name = json.name || null
        if (name === null) {
            throw Error("tunnel name cannot be empty")
        }

        let state = json.state || null

        let connected = false
        if (state != null) {
            connected = clean(state).toLowerCase() === "connected";
        }

        return new Tunnel(name, state, connected);
    }

    static fromJSONArray(arr) {
        return arr.map(obj => Tunnel.fromJSON(obj));
    }
}

class CoretunnelCtl {
    constructor(app, logger) {
        app = app || null
        if (!app) {
            throw new Error("app cannot be null");
        }
        this.currentApp = app

        logger = logger || null
        if (!logger) {
            throw new Error("logger cannot be null");
        }
        this.log = logger
    }

    shQuoteSingle(s) {
        // Safe single-quote for sh: ' -> '\'' .
        return "'" + String(s).replace(/'/g, "'\\''") + "'";
    }


    runAppleScript(src) {
        const cmd = "osascript -e " + this.shQuoteSingle(src);
        this.log.debug("running apple script with osascript")
        return this.currentApp.doShellScript(cmd);
    }

    runAppleScriptWithArgs(src, args) {
        const base = "osascript -e " + this.shQuoteSingle(src) + " -- "
        const a = args.map(x => this.shQuoteSingle(String(x))).join(" ")
        return this.currentApp.doShellScript(base + a)
    }

    list() {
        this.log.debug("running CoretunnelCtl.list()")
        let raw = JSON.parse(this.runAppleScript(listASQuery))
        return Tunnel.fromJSONArray(raw)
    }

    connect(tunnelName) {
        this.log.debug("running CoretunnelCtl.connect()")
        return this.runAppleScriptWithArgs(actionASQuery, ["connect", tunnelName])
    }

    disconnect(tunnelName) {
        this.log.debug("running CoretunnelCtl.disconnect()")
        return this.runAppleScriptWithArgs(actionASQuery, ["disconnect", tunnelName])
    }
}

class CoretunnelWorkflow {
    constructor(argv=null) {
        this.currentApp = Application.currentApplication()
        this.currentApp.includeStandardAdditions = true

        if (argv != null) {
            this.argv = argv
        }

        let logLevel = ObjC.unwrap(
            $.NSProcessInfo.processInfo.environment.objectForKey("log_level"))
        if (logLevel === undefined || logLevel === null) {
            logLevel = "error"
        } 

        this.log = new SimpleLogger(logLevel)

        this.corectl = new CoretunnelCtl(this.currentApp, this.log)
    }

    // parses command line args and runs the appropriate command
    run() {
        let cmd = clean(this.argv[0] || "").toLowerCase();
        let arg = this.argv.slice(1).join(" ");

        this.log.debug(`parsed command: ${cmd}`)
        this.log.debug(`parsed args: ${arg}`)

        try {
            switch(cmd) {
                case "help":
                    return this.showHelp();
                case "list":
                    return this.list(arg);
                case "disconnect":
                    return this.runAction("disconnect", arg);
                case "connect":
                    return this.runAction("connect", arg);
                case "toggle":
                    return this.toggle(arg);
                default:
                    if (this.isCalledFromAlfred()) {
                        return this.returnErr(null, "Invalid command specified")
                    }
                    return this.showHelp();
            }
        } catch (e) {
            if (this.isCalledFromAlfred()) {
                return this.returnErr(null, String(e))
            }
            return this.j({ ok: false, command: cmd, error: String(e) });
        }
    }

    getTunnelByName(tunnelName) {
        let tunnels = this.corectl.list()
        let tunnel = tunnels.find(t => t.name === tunnelName)
        return tunnel
    }

    tunnelExists(tunnelName) {
        let tunnels = this.corectl.list()
        let exists = tunnels.some(t => t.name === tunnelName)
        return exists
    }

    toggle(tunnelName) {
        tunnelName = clean(tunnelName)
        if (!tunnelName) {
            throw new Error("<tunnel name> is required for toggle. See help for details.")
        }

        let tunnel = this.getTunnelByName(tunnelName)
        if (!tunnel) {
            throw new Error(`tunnel [${tunnelName}] not found`)
        }

        let action = tunnel.connected ? "disconnect" : "connect"
        this.log.debug(`running toggle with action=${action} and tunnelName=${tunnelName}`)
        this.corectl[action](tunnelName)
        return this.j({ ok: true, action: action, name: tunnelName });
    }

    runAction(action, tunnelName) {
        action = action || null
        if (!action) {
            throw new Error("action is required for runAction");
        }

        if (!["connect", "disconnect"].includes(action)) {
            throw new Error("invalid action is specified for runAction; possible actions are: connect, disconnect");
        }

        tunnelName = clean(tunnelName)
        if (!tunnelName) {
            throw new Error(`<tunnel name> is required for ${action}. See help for details.`);
        }

        if (!this.tunnelExists(tunnelName)) {
            throw new Error(`tunnel [${tunnelName}] not found`)
        }

        this.log.debug(`running runAction with action=${action} and tunnelName=${tunnelName}`)
        this.corectl[action](tunnelName)
        return this.j({ ok: true, action: action, name: tunnelName });
    }

    list(query) {
        query = clean(query || "").toLowerCase()
        this.log.debug(`running list command with query "${query}"`)

        let tunnels = this.corectl.list()

        if (query.length > 0) {
            tunnels = tunnels.filter(t => t.name.toLowerCase().includes(query));
        }

        this.log.debug("list command executed successfully")

        if (this.isCalledFromAlfred()) {
            let items = tunnels.map(t => {
                let action = t.connected ? "disconnect" : "connect"
                let icon = t.connected ? "🟢" : "⚪"
                const iconPath = t.connected
                    ? "assets/coretunnel-connected.png"
                    : "assets/coretunnel-disconnected.png";
                return {
                    title: t.name,
                    subtitle: `${t.state} ${icon}  ↵ ${action}`,
                    arg: t.name,
                    icon: { path: iconPath },
                    match: t.name,
                }
            })
            return this.j({ items: items })
        }

        return this.j({ ok: true, query, tunnels });
    }

    showHelp() {
        return usageText
    }


    j(payload) {
        return JSON.stringify(payload, null, 2);
    }

    returnErr(title, subtitle) {
        title = title || "Core Tunnel: error"
        subtitle = subtitle || "Check workflow debug window for details"

        return this.j({ items: [{
            "uid": "corectl-error",
            "title": title,
            "subtitle": subtitle,
            "valid": false,
        }]})
    }

    isCalledFromAlfred() {
        return this.getEnvVar("alfred_version") == null ? false : true
    }

    getEnvVar(name) {
        let variable = ObjC.unwrap(
            $.NSProcessInfo.processInfo.environment.objectForKey(name))
        return variable === undefined ? null : variable
    }
}

function run(argv) {
    let workflow = new CoretunnelWorkflow(argv)
    return workflow.run()
}
