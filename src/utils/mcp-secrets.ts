export const MCP_SECRET_KEY_PREFIX = "mcpSecret:"

export function getMcpSecretKey(referenceName: string): string {
	return `${MCP_SECRET_KEY_PREFIX}${referenceName}`
}

export function extractMcpSecretReferences(value: unknown): string[] {
	const references = new Set<string>()
	const pattern = /\$\{secret:([A-Za-z0-9_.-]+)\}/g

	const visit = (item: unknown): void => {
		if (typeof item === "string") {
			for (const match of item.matchAll(pattern)) {
				references.add(match[1])
			}
		} else if (Array.isArray(item)) {
			item.forEach(visit)
		} else if (item && typeof item === "object") {
			Object.values(item).forEach(visit)
		}
	}

	visit(value)
	return Array.from(references)
}

export async function injectMcpSecrets<C>(
	config: C,
	getSecret: (key: string) => Promise<string | undefined>,
	resolveMissingSecret?: (referenceName: string) => Promise<string | undefined>,
): Promise<C> {
	const isObject = typeof config === "object"
	let configString = isObject ? JSON.stringify(config) : String(config)

	for (const referenceName of extractMcpSecretReferences(config)) {
		let secret = await getSecret(getMcpSecretKey(referenceName))

		if (secret === undefined && resolveMissingSecret) {
			secret = await resolveMissingSecret(referenceName)
		}

		if (secret === undefined) {
			throw new Error(
				`Missing MCP secret "${referenceName}". Set it with VS Code SecretStorage or the MCP credential action.`,
			)
		}

		configString = configString.replace(
			new RegExp(`\\$\\{secret:${referenceName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\}`, "g"),
			() => JSON.stringify(secret).slice(1, -1),
		)
	}

	return (isObject ? JSON.parse(configString) : configString) as C
}
