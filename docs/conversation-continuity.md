# Continue the same conversation

Someone asks a question in their project chat and receives an answer. They open the project's skin and see those messages in order, with the original wording and speakers. They reply from the skin. When they return to their original chat, their reply and the agent's response are already there. They can carry on from either surface without copying a message or restating the project.

This is the product requirement for Hayiti and weightomo. Both currently share **domain records** with ChatGPT. Two-way access to the original conversation is still an open integration. Passing the [record checks](skin-contract.md) demonstrates that a stop, meal or saved note made it across.

## What each skin contributes

| Skin | Conversation in context | What the skin shows |
| --- | --- | --- |
| Hayiti | With a particular trip day selected, ask “What did we decide about this stop?” The agent should know the visible trip, date and selected stop when the user refers to them. | The route, stops and their evidence beside the conversation. Changing the selection changes the context for the next question. |
| weightomo | Ask for help choosing lunch before ordering. A question expresses an intention. Record a meal only after the user confirms what they ate. | The user's journal and statistics derived from recorded observations. A person can use the conversation and these views without entering a weight or setting a weight goal. |

The conversation belongs to the signed-in person and their chosen project. Each skin uses its own relevant thread and selection. Opening another project or account must keep those histories separate. Agent presence means the user can address the agent in context. Whether it should initiate a conversation is a separate user preference.

## Check a release

1. In a synthetic account, start a native project conversation. Include a question and an agent reply that create no domain record.
2. Open the skin as the same person. Compare the visible history with the original thread, including the wording, speaker and order of the earlier exchange.
3. Select a domain view and ask a follow-up from the skin. Verify the agent uses the right selection. Check the original native thread for the new question and answer, each appearing once. Repeat after a lost acknowledgement.
4. In the native thread, ask one more question about the exchange. Reopen the skin on another device and compare the histories again.
5. Switch to another private project and another account. Check that neither exposes the first thread or its selected context.

The [conversation scenario](../contract/conversation.ts) can exercise cross-surface ordering, replies, retries and isolation through a provider adapter. Its fixture tests check the scenario itself. Release evidence requires the actual native chat and the actual skin. Record which provider, surfaces and account boundary were exercised. Check the agent's use of a selected view on the hosted integration as well.

## What the ChatGPT integration exposes today

| Surface | Documented capability | Effect on the requirement |
| --- | --- | --- |
| Signed-in standalone site | Sign-in establishes the visitor's identity. Even the optional plan-usage grant excludes their personal ChatGPT conversations. | We have no documented interface for a standalone site to read the original native thread and append turns to it. |
| Skin embedded in ChatGPT | An MCP Apps component can send a follow-up into the active chat and update the model's context with the current selection. | The native conversation can continue around the component. This alone does not carry its history into the standalone site. |
| Application using the OpenAI API | A developer can create a durable API conversation for an application. | That conversation has its own identifier. Connecting a model or restoring saved notes does not establish continuity with an existing ChatGPT thread. |

[Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) · [MCP Apps user interfaces](https://developers.openai.com/plugins/build/chatgpt-ui) · [OpenAI API conversation state](https://developers.openai.com/api/docs/guides/conversation-state)
