// npx vitest run src/integrations/terminal/__tests__/TerminalRegistry.spec.ts

import { EventEmitter } from "events"
import * as vscode from "vscode"
import { Terminal } from "../Terminal"
import { TerminalRegistry } from "../TerminalRegistry"
import type { RooTerminalProcess, RooTerminalProcessEvents } from "../types"

const PAGER = process.platform === "win32" ? "" : "cat"

class TestTerminalProcess extends EventEmitter<RooTerminalProcessEvents> implements RooTerminalProcess {
	public command = ""
	public isHot = false

	public async run(_command: string): Promise<void> {}
	public continue(): void {}
	public abort(): void {}
	public hasUnretrievedOutput(): boolean {
		return false
	}
	public getUnretrievedOutput(): string {
		return ""
	}
	public trimRetrievedOutput(): void {}
}

vi.mock("execa", () => ({
	execa: vi.fn(),
}))

describe("TerminalRegistry", () => {
	let mockCreateTerminal: any

	beforeEach(() => {
		mockCreateTerminal = vi.spyOn(vscode.window, "createTerminal").mockImplementation(
			(...args: any[]) =>
				({
					exitStatus: undefined,
					name: "Roo Code",
					processId: Promise.resolve(123),
					creationOptions: {},
					state: {
						isInteractedWith: true,
						shell: { id: "test-shell", executable: "/bin/bash", args: [] },
					},
					dispose: vi.fn(),
					hide: vi.fn(),
					show: vi.fn(),
					sendText: vi.fn(),
					shellIntegration: {
						executeCommand: vi.fn(),
					},
				}) as any,
		)
	})

	describe("createTerminal", () => {
		it("creates terminal with PAGER set appropriately for platform", () => {
			TerminalRegistry.createTerminal("/test/path", "vscode")

			expect(mockCreateTerminal).toHaveBeenCalledWith({
				cwd: "/test/path",
				name: "Roo Code",
				iconPath: expect.any(Object),
				env: {
					PAGER,
					ROO_ACTIVE: "true",
					VTE_VERSION: "0",
					PROMPT_EOL_MARK: "",
				},
			})
		})

		it("adds PROMPT_COMMAND when Terminal.getCommandDelay() > 0", () => {
			// Set command delay to 50ms for this test
			const originalDelay = Terminal.getCommandDelay()
			Terminal.setCommandDelay(50)

			try {
				TerminalRegistry.createTerminal("/test/path", "vscode")

				expect(mockCreateTerminal).toHaveBeenCalledWith({
					cwd: "/test/path",
					name: "Roo Code",
					iconPath: expect.any(Object),
					env: {
						PAGER,
						ROO_ACTIVE: "true",
						PROMPT_COMMAND: "sleep 0.05",
						VTE_VERSION: "0",
						PROMPT_EOL_MARK: "",
					},
				})
			} finally {
				// Restore original delay
				Terminal.setCommandDelay(originalDelay)
			}
		})

		it("adds Oh My Zsh integration env var when enabled", () => {
			Terminal.setTerminalZshOhMy(true)
			try {
				TerminalRegistry.createTerminal("/test/path", "vscode")

				expect(mockCreateTerminal).toHaveBeenCalledWith({
					cwd: "/test/path",
					name: "Roo Code",
					iconPath: expect.any(Object),
					env: {
						PAGER,
						ROO_ACTIVE: "true",
						VTE_VERSION: "0",
						PROMPT_EOL_MARK: "",
						ITERM_SHELL_INTEGRATION_INSTALLED: "Yes",
					},
				})
			} finally {
				Terminal.setTerminalZshOhMy(false)
			}
		})

		it("adds Powerlevel10k integration env var when enabled", () => {
			Terminal.setTerminalZshP10k(true)
			try {
				TerminalRegistry.createTerminal("/test/path", "vscode")

				expect(mockCreateTerminal).toHaveBeenCalledWith({
					cwd: "/test/path",
					name: "Roo Code",
					iconPath: expect.any(Object),
					env: {
						PAGER,
						ROO_ACTIVE: "true",
						VTE_VERSION: "0",
						PROMPT_EOL_MARK: "",
						POWERLEVEL9K_TERM_SHELL_INTEGRATION: "true",
					},
				})
			} finally {
				Terminal.setTerminalZshP10k(false)
			}
		})
	})

	describe("terminal closure", () => {
		it("completes an active command when its VS Code terminal closes", () => {
			let onClose: ((terminal: vscode.Terminal) => void) | undefined
			vi.spyOn(vscode.window, "onDidCloseTerminal").mockImplementation((handler) => {
				onClose = handler
				return { dispose: vi.fn() }
			})
			TerminalRegistry.initialize()
			const terminal = TerminalRegistry.createTerminal("/test/path", "vscode") as Terminal
			const activeProcess = new TestTerminalProcess()
			const terminalClosed = vi.fn()
			const executionComplete = vi.fn()
			activeProcess.on("terminal_closed", terminalClosed)
			activeProcess.on("shell_execution_complete", executionComplete)
			terminal.process = activeProcess
			Object.defineProperty(terminal.terminal, "exitStatus", { value: { code: 0 } })

			onClose?.(terminal.terminal)

			expect(terminalClosed).toHaveBeenCalledOnce()
			expect(executionComplete).toHaveBeenCalledWith({ exitCode: 0 })
			expect(terminal.process).toBeUndefined()
		})
	})
})
