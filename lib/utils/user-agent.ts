/**
 * Navegador e sistema em português simples, a partir do "user agent".
 * Só para leitura humana no histórico de acessos; não é identificação
 * confiável (o navegador pode informar qualquer coisa).
 */
export function describeUserAgent(ua: string | null | undefined): string {
  if (!ua || !ua.trim()) return "Não informado";
  const s = ua;

  let browser = "Navegador desconhecido";
  if (/Edg\//.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/.test(s)) browser = "Opera";
  else if (/SamsungBrowser\//.test(s)) browser = "Samsung Internet";
  else if (/Firefox\/|FxiOS\//.test(s)) browser = "Firefox";
  else if (/Chrome\/|CriOS\//.test(s)) browser = "Chrome";
  else if (/Safari\//.test(s)) browser = "Safari";

  let system = "";
  if (/Windows NT/.test(s)) system = "Windows";
  else if (/iPhone/.test(s)) system = "iPhone";
  else if (/iPad/.test(s)) system = "iPad";
  else if (/Android/.test(s)) system = "Android";
  else if (/Mac OS X|Macintosh/.test(s)) system = "Mac";
  else if (/Linux/.test(s)) system = "Linux";

  return system ? `${browser} no ${system}` : browser;
}
