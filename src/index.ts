import express, { Request, Response, NextFunction } from "express";
import { OpenAI } from "openai";
import * as dotenv from "dotenv";
import { timingSafeEqual } from "node:crypto";

type Convert = (code: string) => Promise<string>;

export function createApp(convert: Convert, token?: string) {
    const app = express();
    app.disable("x-powered-by");
    app.use(express.json({ limit: "32kb" }));

    app.post("/api", async (req: Request, res: Response) => {
        if (token) {
            const actual = Buffer.from(req.get("authorization") || "");
            const expected = Buffer.from(`Bearer ${token}`);
            if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
                res.status(401).json({ error: "Não autorizado" });
                return;
            }
        }
        const code: unknown = req.body?.code;
        if (typeof code !== "string" || code.trim().length === 0 || code.length > 12000) {
            res.status(400).json({ error: "Informe código entre 1 e 12000 caracteres" });
            return;
        }
        try {
            const result = await convert(code);
            res.type("text/plain").send(result);
        } catch {
            res.status(502).json({ error: "Falha na conversão" });
        }
    });
    app.use((err: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
        if (err.status === 413) return res.status(413).json({ error: "Corpo muito grande" });
        if (err.status === 400) return res.status(400).json({ error: "Corpo inválido" });
        return res.status(500).json({ error: "Falha interna" });
    });
    return app;
}

if (require.main === module) {
    dotenv.config();
    const host = process.env.HOST || "127.0.0.1";
    const token = process.env.CONVERTER_TOKEN;
    if (!["127.0.0.1", "::1", "localhost"].includes(host) && (!token || token.length < 32)) {
        throw new Error("CONVERTER_TOKEN de ao menos 32 caracteres necessário fora de localhost");
    }
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("Configure OPENAI_API_KEY no ambiente");
    const openai = new OpenAI({ apiKey: key, timeout: 30000, maxRetries: 0 });
    const app = createApp(async (code) => {
        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: "Converta o código de automação fornecido para a sintaxe do Robot Framework. Retorne apenas o código." },
                { role: "user", content: code }
            ],
            max_tokens: 2048
        });
        return response.choices[0]?.message.content ?? "";
    }, token);
    app.listen(Number(process.env.PORT || 3001), host, () => console.log("Servidor online!"));
}
