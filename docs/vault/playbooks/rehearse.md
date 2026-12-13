# Present Afterglow live

Use the same browser profile for steps 1–11. The two production accounts sign in through Supabase. The scripted night stays in this browser and starts at 7 pm New York time. Keep the video under three minutes. Show the map within the first 20 seconds.

## Before each take

1. Pre-record the Bilt Member MCP clip in your MCP client (see [Record the MCP clip](#record-the-mcp-clip)). Blur real points values and account details.
2. In a separate browser profile, open [regular Flyer](https://flyer-nyc.netlify.app/?demo=off). Sign in with a regular account outside rehearsal. Signed-out visitors cannot see the Whop offer. Load [Rooftop Vinyl Night](https://flyer-nyc.netlify.app/?flyer=00000000-0000-4000-8000-020000000001) there for the Whop shot.
3. In the main window, open [Reset and start as Tony](https://flyer-nyc.netlify.app/?demo=reset). This clears both rehearsal profiles, including saved plans, passes and new posts.
4. Open [regular Flyer](https://flyer-nyc.netlify.app/?demo=off) to leave any local shortcut. Use **Log in** with Tony’s production credentials.

## Script

1. **Map (0:00–0:20).** Start on Tony’s map. Pan once across the decluttered map. Point out the upright flyer cards, the small vibe dots for quiet events and the pulsing Drop pin. Tap the **Bilt events** chip.
2. **Bilt member problem (0:20–0:45).** Say: “Rent Day gets members into Bilt on the first. Flyer gets them out every Friday night.” Cut to the MCP clip. Show `get_loyalty_user` and the `DINING` `omnisearch` results, then the profile with points, tier and nearby partners.
3. **Bilt Checkout (0:45–1:10).** Tap Afterglow and select it again if the pin opens a list. Show the three friends. Tap **Claim with Bilt Checkout**.
4. Show the **Payment successful ✓** screen and the QR pass. Say: “Payment is simulated in this demo. Outside rehearsal, `?checkout=live` opens Bilt’s staging checkout.” Tap **Back to Flyer**.
5. Tap the **My passes** chip. The pass stays on Afterglow. Clear the chip.
6. **Plan the night (1:10–1:40).** Tap **Find something before**. Point out the venue star and numbered options. Add Juniper Table to the plan. This saves a stop without reserving a table.
7. Tap **Find something after** and open Back to the ’80s from the map or list. Show the five friends. Tap **I'm going**.
8. **Retention loop (1:40–2:05).** Select Alex and Paulie, then **Invite 2 friends**. Alex accepts automatically after about two seconds. No messages leave your browser. Point out Alex accepted, Paulie pending, six friends and 25 demo points.
9. Close the card and open **Tonight’s plan**. Scroll to the third stop. Close the plan.
10. Tap the profile avatar, scroll down and tap **Log out**. Sign in as D-Sol in the same browser. Open the profile and show Tony under Hosting.
11. Tap **Host event** and choose **Exact dates**. Enter a future show with a venue and select **Offer Afterglow Club**. Tap **Drop it**. Show the Afterglow Club preview. It cannot charge anyone.
12. **Whop (2:05–2:25).** Switch to the second window. Scroll below the free RSVP on Rooftop Vinyl Night.

    > **Warning:** The Whop checkout is live and charges $5 USD now and every 30 days. Stop on the checkout page. Do not pay.

    Tap **Join with Whop ↗** or **Reopen Whop checkout ↗** for a pending order. Show the real Whop checkout page.

    Say “Vinyl Club NYC offers private set lists for $5 every 30 days. Flyer verifies the signed payment and checks membership before showing the set list.”
13. **Live web and Netlify (2:25–2:45).** Return to the regular account’s map in the second window. Show the web flyers. Say: “String and NYC Open Data feed the map. Netlify imports events hourly. Every 15 minutes, it removes flyers for events that ended over seven days ago.”
14. **Close (2:45–3:00).** Name what is missing from Bilt MCP and Checkout: production web OAuth, a link from MCP identity to Checkout for pay-with-points, and multi-merchant catalogs. End on why Bilt should build it.

Return to D-Sol’s window and use **Profile → Log out** to finish. Run `?demo=reset` before every new take. The older two-tab shortcuts still work for rehearsal. They bypass sign-in and have **Exit demo** instead. Regular logins share one session across tabs.

## Record the MCP clip

1. Register `https://mcp.bilt.com/mcp` over HTTP with client ID `hackathon-connector` and localhost callback port `45454`.
2. Select `bilt` in the MCP client and sign in.
3. Ask for points and tier with `get_loyalty_user`. Search `DINING` near the demo neighborhood with `omnisearch`.
4. Follow the [local Bilt demo](../../../README.md#run-the-bilt-demo-locally) to load the snapshot at localhost:8888. Record the profile with points and tier.
5. Keep tokens, member IDs and raw responses out of the recording.
