import { extractMcpSecretReferences, getMcpSecretKey, injectMcpSecrets } from "../mcp-secrets"

describe("MCP secret references", () => {
	it("extracts unique secret references recursively", () => {
		const config = {
			headers: {
				Authorization: "Bearer ${secret:linear-token}",
				"X-Second": "${secret:secondary}",
			},
			args: ["${secret:linear-token}"],
		}

		expect(extractMcpSecretReferences(config)).toEqual(["linear-token", "secondary"])
	})

	it("uses a namespaced SecretStorage key", () => {
		expect(getMcpSecretKey("linear-token")).toBe("mcpSecret:linear-token")
	})

	it("injects stored secrets without mutating the original config", async () => {
		const original = {
			headers: {
				Authorization: "Bearer ${secret:linear-token}",
				"X-Quote": "${secret:token-with-specials}",
			},
		}
		const secrets: Record<string, string> = {
			"mcpSecret:linear-token": "secret-value",
			"mcpSecret:token-with-specials": 'a"b\\c',
		}

		const injected = await injectMcpSecrets(original, async (key) => secrets[key])

		expect(injected).toEqual({
			headers: {
				Authorization: "Bearer secret-value",
				"X-Quote": 'a"b\\c',
			},
		})
		expect(original.headers.Authorization).toBe("Bearer ${secret:linear-token}")
	})

	it("stores a secret supplied by the missing-secret callback", async () => {
		const secrets: Record<string, string> = {}
		const config = { env: { API_KEY: "${secret:api-key}" } }

		const injected = await injectMcpSecrets(
			config,
			async (key) => secrets[key],
			async (referenceName) => {
				secrets[getMcpSecretKey(referenceName)] = "prompted-secret"
				return "prompted-secret"
			},
		)

		expect(injected).toEqual({ env: { API_KEY: "prompted-secret" } })
	})

	it("rejects missing secrets when no prompt callback is provided", async () => {
		await expect(
			injectMcpSecrets({ headers: { Authorization: "${secret:missing}" } }, async () => undefined),
		).rejects.toThrow('Missing MCP secret "missing"')
	})
})
