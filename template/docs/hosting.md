# Host __SKIN_NAME__

A host signs visitors in and tells the journal who they are. The journal keeps no accounts of its own and never sees a password.

This skin was created for __PROVIDER_NAME__, so it runs on the `__PROVIDER_HOST__` host. Both hosts below ship with it. To move, name the other one on the last line of [the host module](../src/server/host.ts).

| Host | Use it for | Who signs people in |
| --- | --- | --- |
| [`sites`](#chatgpt-sites) | ChatGPT | ChatGPT Sites, with the visitor’s ChatGPT account |
| [`signedToken`](#any-host-with-a-sign-in) | Claude, or any chat app that connects over OAuth | A sign-in service you choose |

## ChatGPT Sites

Create or select your own Sites installation. Set the host-issued project ID in that installation’s `.openai/hosting.json`, bind D1 as `DB`, and enable the `mcp` capability.

```json
{
  "project_id": "<your site project ID>",
  "d1": "DB",
  "capabilities": ["mcp"]
}
```

Run `npm ci` and `npm run check`. Publish the built Worker at `dist/server/index.js` with the host manifest and the schema-only migrations under `drizzle/`. Keep the site’s verified identity gateway in front of the Worker. That gateway handles sign-in and strips client-supplied identity headers. Give each installation its own storage. A public site audience lets guests reach the introduction while the app protects the journal and its data.

Connect this installation’s app to your conversation in ChatGPT.

## Any host with a sign-in

Run the built Worker at `dist/server/index.js` anywhere that can bind a D1-compatible database as `DB`, and apply the migrations under `drizzle/`. Then give it a sign-in service that issues signed tokens (JWTs) and publishes its signing keys. That can be an identity provider, or a gateway in front of the Worker.

| Setting | What to put there |
| --- | --- |
| `IDENTITY_ISSUER` | The issuer every token names in `iss`. Chat apps are sent there to sign in. |
| `IDENTITY_AUDIENCE` | The audience a token must name in `aud`. Use this journal’s MCP address, `https://<your site>/mcp`, unless your sign-in service assigns one. |
| `IDENTITY_KEYS` | The address of the issuer’s signing keys, a JWKS document. |
| `IDENTITY_SIGN_IN` | Where a browser signs in. `{return_to}` becomes the path to come back to and `{return_url}` the full address. |
| `IDENTITY_SIGN_OUT` | Where a browser signs out. It takes the same two placeholders. |
| `IDENTITY_HEADER` | Optional. The header your gateway forwards the token in. `Authorization: Bearer` always works. |

The journal accepts a token signed with RS256 or ES256 by one of those keys, from that issuer, for that audience, before it expires. The token’s subject, `sub`, is the account. A person must get the same subject on the website and in chat, or they will see two journals.

**The website.** The journal does not run a sign-in flow or set a cookie. Put `/journal`, `/api/journal` and `/signin` behind a gateway that signs the visitor in and forwards their token.

**The chat app.** Tool discovery is open. A tool call without a token gets a 401 that points to `/.well-known/oauth-protected-resource/mcp`, and that document names your issuer. The chat app signs the person in there and sends the token on the next call. For that to work without setup, the issuer has to act as an OAuth authorization server for MCP clients. Leave `/mcp` reachable so the chat app gets that answer, unless your gateway signs chat apps in itself.

Connect it by its MCP address, `https://<your site>/mcp`:

- **Claude:** open **Customize > Connectors**, choose **Add custom connector** and enter the address. On Team and Enterprise plans an Owner adds it for the organization. See [adding a custom connector](https://claude.com/docs/connectors/custom/add-unlisted).
- **ChatGPT:** on the web, open **Plugins**, select **+**, choose **Add custom MCP server**, enter the address and pick OAuth. See [adding a custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server).

## Check the deployed site

Open the homepage signed out, follow the sign-in link and save a note. Open the homepage again in the same session and confirm it returns to the journal. Read that note from the connected app, correct it there, and reload the website. Test a second account with its own entries.
