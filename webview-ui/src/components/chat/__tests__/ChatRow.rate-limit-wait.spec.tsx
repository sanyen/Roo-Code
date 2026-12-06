import React from "react"

import { render, screen } from "@/utils/test-utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ExtensionStateContextProvider } from "@src/context/ExtensionStateContext"
import { ChatRowContent } from "../ChatRow"

// Mock i18n
vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string, values?: Record<string, number | string>) => {
			const map: Record<string, string> = {
				"chat:apiRequest.title": "API Request",
				"chat:apiRequest.streaming": "API Request...",
				"chat:apiRequest.rateLimitWait": "Rate limiting",
				"chat:apiRequest.failed": "API Request Failed",
				"chat:apiRequest.errorTitle": "Provider Error",
				"chat:apiRequest.errorMessage.unknown": "Unknown API error. Please report this on GitHub.",
				"chat:apiRequest.errorMessage.docs": "Docs",
			}
			if (key === "chat:apiRequest.processingProgress") {
				return `${values?.processed}/${values?.total} tokens - ${values?.percent}%`
			}
			if (key === "chat:apiRequest.tokenSummary") {
				return `${values?.input} in / ${values?.output} out - ${values?.speed} tk/s`
			}
			return map[key] ?? key
		},
		i18n: {
			exists: () => false,
		},
	}),
	Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
	initReactI18next: { type: "3rdParty", init: () => {} },
}))

const queryClient = new QueryClient()

function renderChatRow(message: any, isLast = false) {
	return render(
		<ExtensionStateContextProvider>
			<QueryClientProvider client={queryClient}>
				<ChatRowContent
					message={message}
					isExpanded={false}
					isLast={isLast}
					isStreaming={false}
					onToggleExpand={() => {}}
					onSuggestionClick={() => {}}
					onBatchFileResponse={() => {}}
					onFollowUpUnmount={() => {}}
					isFollowUpAnswered={false}
				/>
			</QueryClientProvider>
		</ExtensionStateContextProvider>,
	)
}

describe("ChatRow - rate limit wait", () => {
	it("renders a non-error progress row for api_req_rate_limit_wait", () => {
		const message: any = {
			type: "say",
			say: "api_req_rate_limit_wait",
			ts: Date.now(),
			partial: true,
			text: JSON.stringify({ seconds: 1 }),
		}

		renderChatRow(message)

		expect(screen.getByText("Rate limiting")).toBeInTheDocument()
		// Should show countdown, but should NOT show the error-details affordance.
		expect(screen.getByText("1s")).toBeInTheDocument()
		expect(screen.queryByText("Details")).toBeNull()
	})

	it("renders nothing when rate limit wait is complete", () => {
		const message: any = {
			type: "say",
			say: "api_req_rate_limit_wait",
			ts: Date.now(),
			partial: false,
			text: undefined,
		}

		const { container } = renderChatRow(message)

		// The row should be hidden when rate limiting is complete
		expect(screen.queryByText("Rate limiting")).toBeNull()
		// Nothing should be rendered
		expect(container.firstChild).toBeNull()
	})

	it("links unknown API errors to GitHub issues", () => {
		const message: any = {
			type: "say",
			say: "api_req_retry_delayed",
			ts: Date.now(),
			text: "599 Provider returned an unknown error",
		}

		renderChatRow(message)

		expect(screen.getByText("Unknown API error. Please report this on GitHub.")).toBeInTheDocument()
		expect(screen.getByRole("link", { name: /Docs/ })).toHaveAttribute(
			"href",
			"https://github.com/RooCodeInc/Roo-Code/issues/new?template=bug_report.yml",
		)
	})

	it("shows provider-reported prompt processing progress while the request is active", () => {
		renderChatRow(
			{
				type: "say",
				say: "api_req_started",
				ts: Date.now(),
				partial: true,
				text: JSON.stringify({ promptTokensProcessed: 123400, promptTokensTotal: 200000 }),
			},
			true,
		)

		expect(screen.getByText("API Request - 123.4k/200k tokens - 62%")).toBeInTheDocument()
	})

	it("shows token usage and generation speed after the request completes", () => {
		renderChatRow({
			type: "say",
			say: "api_req_started",
			ts: Date.now(),
			partial: false,
			text: JSON.stringify({
				cost: 0.001,
				tokensIn: 100,
				tokensOut: 20,
				generationSpeedTokensPerSecond: 10,
			}),
		})

		expect(screen.getByText("API Request - 100 in / 20 out - 10.0 tk/s")).toBeInTheDocument()
	})

	it("formats large input and output token counts compactly", () => {
		renderChatRow({
			type: "say",
			say: "api_req_started",
			ts: Date.now(),
			partial: false,
			text: JSON.stringify({
				cost: 0.001,
				tokensIn: 123400,
				tokensOut: 234567,
				generationSpeedTokensPerSecond: 10,
			}),
		})

		expect(screen.getByText("API Request - 123.4k in / 234.6k out - 10.0 tk/s")).toBeInTheDocument()
	})
})
