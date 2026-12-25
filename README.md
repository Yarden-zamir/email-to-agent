# email-to-agent

An email to your special address starts an agent in [T3 Code](https://github.com/pingdotgg/t3code). If the email mentions tomato, you get an email that says so. If not, the agent ignores it. Nothing polls.

```
email → Cloudflare Email Routing → Worker → T3 Code webhook → agent
                                     ↑                          │ tomato?
             email to you ← Worker ← signed notify link ←───────┘
```

You need a domain on a free Cloudflare account, Node.js, and a T3 Code with webhook schedules and remote access.

## Set it up

1. Get the code and sign in to Cloudflare.

   ```sh
   git clone https://github.com/Yarden-zamir/email-to-agent && cd email-to-agent
   npm install
   npx wrangler login
   cp .env.example .env
   ```

2. In T3 Code, add a project for an empty folder without Git, so runs make no worktrees. Give it a scheduled task: trigger **Webhook**, a new thread for each run, permission mode **Auto**, and the text of [prompt.md](prompt.md) as the prompt. Put its webhook URL in `.env` as `HOOK_URL`.

3. Deploy. Fill in the rest of `.env` (the deploy prints `URL`), then upload it.

   ```sh
   npx wrangler deploy
   npx wrangler secret bulk .env
   ```

4. Turn on Email Routing, confirm your own address from the email Cloudflare sends you, and send the special address to the Worker.

   ```sh
   npx wrangler email routing enable example.com
   npx wrangler email routing addresses create you@gmail.com
   npx wrangler email routing rules create example.com --match-type literal --match-field to \
     --match-value agent@example.com --action-type worker --action-value email-to-agent
   ```

   `enable` changes the MX records of the domain. If it already receives mail somewhere else, use another domain.

Send `agent@example.com` an email about tomatoes. If the answer lands in spam, add a Gmail filter for `from:agent@example.com` with **Never send it to Spam**.

## Know this first

- **Anyone can write to the address, and an agent on your computer reads it.** The prompt marks the email as untrusted, but that is no guarantee. Never use full access for this task.
- Every email costs an agent run, spam too.
- The Worker stores nothing. T3 Code keeps the thread of each run with the email in it. An ignored one is archived, not erased.
- The agent sees the first 20,000 characters of the text and no attachments.
- A T3 Code behind Cloudflare Access also needs `ACCESS_ID` and `ACCESS_SECRET` in `.env`: a service token that may reach it.

To do something else with your mail, change `prompt.md` and the message in `worker.js`.
