// /tony/signin sits behind Cloudflare Access. Once Tony has signed in, send him back to the app.
export const onRequestGet = ({ request }) => Response.redirect(new URL("/#home", request.url).toString(), 302);
