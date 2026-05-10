/**
 * Лабораторна №6, варіант 7: Koa, Nodemailer + Mailjet SMTP.
 * Quick Tunnel: cloudflared tunnel --url http://localhost:${PORT}
 */
import "dotenv/config";
import Koa from "koa";
import Router from "@koa/router";
import bodyParser from "@koa/bodyparser";
import serve from "koa-static";
import path from "path";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const MAX_LEN = {
  name: 200,
  subject: 200,
  message: 8000
};

const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function validateContact(body) {
  const errors = [];
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (!name) errors.push("Поле «Ім'я» обов'язкове.");
  else if (name.length > MAX_LEN.name) errors.push(`Ім'я не довше ${MAX_LEN.name} символів.`);

  if (!email) errors.push("Поле «Email» обов'язкове.");
  else if (!EMAIL_RE.test(email)) errors.push("Некоректний формат email.");

  if (!subject) errors.push("Поле «Тема» обов'язкове.");
  else if (subject.length > MAX_LEN.subject) errors.push(`Тема не довша за ${MAX_LEN.subject} символів.`);

  if (!message) errors.push("Поле «Повідомлення» обов'язкове.");
  else if (message.length > MAX_LEN.message)
    errors.push(`Повідомлення не довше ${MAX_LEN.message} символів.`);

  return { ok: errors.length === 0, errors, fields: { name, email, subject, message } };
}

function envTrim(name) {
  const v = process.env[name];
  if (v === undefined || v === null) return "";
  return String(v).trim();
}

function getMailjetTransport() {
  const user = envTrim("MAILJET_SMTP_USER");
  const pass = envTrim("MAILJET_SMTP_PASS");
  if (!user || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    host: envTrim("MAILJET_SMTP_HOST") || "in-v3.mailjet.com",
    port: Number(envTrim("MAILJET_SMTP_PORT")) || 587,
    secure: String(envTrim("MAILJET_SMTP_SECURE")).toLowerCase() === "true",
    auth: { user, pass }
  });
}

let etherealPromise = null;
function getEtherealTransport() {
  if (!etherealPromise) {
    etherealPromise = (async () => {
      const testAccount = await nodemailer.createTestAccount();
      return {
        transport: nodemailer.createTransport({
          host: "smtp.ethereal.email",
          port: 587,
          secure: false,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass
          }
        })
      };
    })();
  }
  return etherealPromise;
}

const app = new Koa();
const router = new Router();

app.use(bodyParser());

router.post("/api/contact", async (ctx) => {
  const validation = validateContact(ctx.request.body);
  if (!validation.ok) {
    ctx.status = 400;
    ctx.body = { ok: false, errors: validation.errors };
    return;
  }

  const mailTo = envTrim("MAIL_TO");
  let mailFrom = envTrim("MAIL_FROM");
  if (!mailTo) {
    ctx.status = 503;
    ctx.body = {
      ok: false,
      errors: ["Сервер не налаштовано: задайте MAIL_TO у .env (пошта одержувача)."]
    };
    return;
  }

  const mj = getMailjetTransport();
  let transport = mj;
  let mailBackend = "mailjet";

  if (!transport) {
    mailBackend = "ethereal";
    try {
      const { transport: ether } = await getEtherealTransport();
      transport = ether;
      if (!mailFrom) {
        mailFrom = '"Сайт (тест)" <ethereal@example.com>';
      }
    } catch (err) {
      console.error("Ethereal:", err);
      ctx.status = 503;
      ctx.body = {
        ok: false,
        errors: [
          "Не вдалося підключити тестову пошту (Ethereal). Додайте у .env MAILJET_SMTP_USER та MAILJET_SMTP_PASS з кабінету Mailjet."
        ]
      };
      return;
    }
  }

  if (!mailFrom) {
    ctx.status = 503;
    ctx.body = {
      ok: false,
      errors: [
        "Сервер не налаштовано: задайте MAIL_FROM у .env (підтверджений відправник у Mailjet)."
      ]
    };
    return;
  }

  const { name, email, subject, message } = validation.fields;
  const text = [
    `Ім'я: ${name}`,
    `Email відправника форми: ${email}`,
    "",
    message
  ].join("\n");

  try {
    const info = await transport.sendMail({
      from: mailFrom,
      to: mailTo,
      replyTo: email,
      subject: `[Зворотний зв'язок] ${subject}`,
      text
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log("Лист (тест Ethereal), перегляд:", previewUrl);
    }

    ctx.status = 200;
    ctx.body = {
      ok: true,
      mailBackend,
      ...(previewUrl ? { previewUrl } : {})
    };
  } catch (err) {
    console.error("sendMail:", err);
    ctx.status = 502;
    ctx.body = {
      ok: false,
      errors: [
        "Не вдалося надіслати лист. Перевірте MAIL_FROM (підтверджений у Mailjet) та ключі SMTP."
      ]
    };
  }
});

app.use(router.routes());
app.use(router.allowedMethods());

app.use(serve(path.join(__dirname, "public")));

app.listen(PORT, () => {
  console.log(`Сервер (Koa): http://localhost:${PORT}`);
  const hasMj = Boolean(envTrim("MAILJET_SMTP_USER") && envTrim("MAILJET_SMTP_PASS"));
  if (hasMj) {
    console.log("Пошта: Mailjet SMTP (Nodemailer).");
  } else {
    console.log(
      "Пошта: без Mailjet — форма працює через тестовий Ethereal; листи на справжню скриньку не йдуть. Додайте MAILJET_SMTP_USER і MAILJET_SMTP_PASS у .env."
    );
  }
});
