import { formatDateID, formatIDR } from "@/lib/utils";

export interface TemplateContext {
  toolName: string;
  clientName: string;
  projectTitle: string;
  totalIDR: number;
  dueDate?: string;
  invoiceNumber?: string;
  paymentUrl?: string;
  items?: Array<{ name: string; percentage?: number; amount_idr: number }>;
}

export interface MessageTemplate {
  id: string;
  label: string;
  subject?: string;
  body: string;
}

function formatItemsLines(
  items?: Array<{ name: string; percentage?: number; amount_idr: number }>
): string {
  if (!items || items.length === 0) return "";
  return items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name}${
          item.percentage !== undefined ? ` (${item.percentage}%)` : ""
        }: ${formatIDR(item.amount_idr)}`
    )
    .join("\n");
}

export function getEmailTemplates(ctx: TemplateContext): MessageTemplate[] {
  const client = ctx.clientName || "Bapak/Ibu";
  const project = ctx.projectTitle || "Proyek Digital";
  const total = formatIDR(ctx.totalIDR);
  const due = ctx.dueDate ? formatDateID(ctx.dueDate) : "sesuai kesepakatan";
  const itemsBlock = formatItemsLines(ctx.items);
  const invNo = ctx.invoiceNumber || "INV-2026-XXX";

  if (ctx.toolName === "issue_invoice_and_payment_link") {
    return [
      {
        id: "formal-invoice",
        label: "Formal & Terstruktur",
        subject: `Invoice Tagihan — ${project} (${total})`,
        body: [
          `Yth. ${client},`,
          ``,
          `Terima kasih atas kepercayaan Anda bekerja sama dengan KawalDeal Studio. Bersama email ini kami lampirkan dokumen Invoice resmi untuk rincian berikut:`,
          ``,
          `• Proyek: ${project}`,
          `• Total Tagihan: ${total}`,
          `• Jatuh Tempo: ${due}`,
          ``,
          `Pembayaran dapat dilakukan secara langsung melalui tautan Midtrans yang tertera pada email ini maupun lampiran PDF Invoice.`,
          ``,
          `Apabila ada pertanyaan terkait tagihan ini, silakan membalas email ini.`,
          ``,
          `Hormat kami,`,
          `KawalDeal Studio`,
        ].join("\n"),
      },
      {
        id: "friendly-invoice",
        label: "Ringkas & Ramah",
        subject: `Tagihan ${project} — KawalDeal Studio`,
        body: [
          `Halo ${client},`,
          ``,
          `Semoga kabarnya baik! Kami sudah menerbitkan invoice untuk proyek ${project} sebesar ${total} dengan jatuh tempo ${due}.`,
          ``,
          `Dokumen PDF terlampir di email ini, dan tautan pembayaran Midtrans siap digunakan kapan saja. Kabari kami ya jika ada yang perlu dibantu.`,
          ``,
          `Terima kasih banyak!`,
          `KawalDeal Studio`,
        ].join("\n"),
      },
    ];
  }

  if (ctx.toolName === "send_overdue_followup") {
    return [
      {
        id: "pro-overdue",
        label: "Sopan & Profesional",
        subject: `Pengingat Pembayaran Invoice ${invNo} — ${project}`,
        body: [
          `Yth. ${client},`,
          ``,
          `Kami ingin mengingatkan secara sopan bahwa invoice ${invNo} untuk ${project} telah melewati tanggal jatuh tempo.`,
          ``,
          ctx.paymentUrl
            ? `Untuk memudahkan proses penyelesaian, pembayaran dapat dilakukan melalui tautan berikut:\n${ctx.paymentUrl}`
            : `Mohon kesediaannya untuk menyelesaikan pembayaran melalui tautan yang telah kami kirimkan sebelumnya.`,
          ``,
          `Jika pembayaran sudah dilakukan, mohon abaikan email ini atau kirimkan bukti transfer agar kami perbarui statusnya.`,
          ``,
          `Terima kasih atas perhatian dan kerja samanya.`,
          ``,
          `Hormat kami,`,
          `KawalDeal Studio`,
        ].join("\n"),
      },
      {
        id: "firm-overdue",
        label: "Tegas (Jatuh Tempo)",
        subject: `[Tindak Lanjut] Invoice Jatuh Tempo ${invNo}`,
        body: [
          `Yth. ${client},`,
          ``,
          `Menindaklanjuti pemberitahuan sebelumnya, kami mencatat bahwa invoice ${invNo} hingga saat ini belum terselesaikan.`,
          ``,
          `Mohon konfirmasi jadwal penyelesaian pembayaran dalam 2×24 jam agar tahapan pengerjaan proyek dapat terus berjalan tanpa penundaan.`,
          ctx.paymentUrl ? `\nTautan pembayaran: ${ctx.paymentUrl}` : ``,
          ``,
          `Terima kasih atas kerja samanya.`,
          ``,
          `Hormat kami,`,
          `KawalDeal Studio`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];
  }

  // Default: Quotation
  return [
    {
      id: "formal-quotation",
      label: "Formal & Terstruktur",
      subject: `Penawaran Resmi: ${project} — KawalDeal Studio`,
      body: [
        `Yth. ${client},`,
        ``,
        `Terima kasih telah menghubungi KawalDeal Studio. Berdasarkan brief yang telah disampaikan, berikut kami kirimkan penawaran resmi untuk proyek ${project}:`,
        ``,
        itemsBlock
          ? `Rincian Termin Pembayaran:\n${itemsBlock}\nTotal Estimasi: ${total}`
          : `Total Estimasi Investasi: ${total}`,
        ``,
        `Dokumen Quotation lengkap dalam format PDF telah kami lampirkan pada email ini. Apabila rincian di atas sudah sesuai, silakan membalas email ini untuk konfirmasi mulai pengerjaan.`,
        ``,
        `Hormat kami,`,
        `KawalDeal Studio`,
      ].join("\n"),
    },
    {
      id: "friendly-quotation",
      label: "Ringkas & Ramah",
      subject: `Proposal & Penawaran ${project}`,
      body: [
        `Halo ${client},`,
        ``,
        `Senang sekali bisa membantu rencana proyek ${project}! Kami sudah menyiapkan estimasi biaya sebesar ${total}${
          itemsBlock ? ` dengan skema termin:\n${itemsBlock}` : ""
        }.`,
        ``,
        `Detail lengkapnya sudah kami lampirkan dalam PDF Quotation. Silakan ditinjau dulu ya—kalau ada yang mau didiskusikan atau disesuaikan, kabari saja!`,
        ``,
        `Salam hangat,`,
        `KawalDeal Studio`,
      ].join("\n"),
    },
  ];
}

export function getWhatsAppTemplates(ctx: TemplateContext): MessageTemplate[] {
  const client = ctx.clientName || "Kak";
  const project = ctx.projectTitle || "proyek Anda";
  const total = formatIDR(ctx.totalIDR);
  const due = ctx.dueDate ? formatDateID(ctx.dueDate) : "sesuai kesepakatan";
  const itemsBlock = formatItemsLines(ctx.items);
  const invNo = ctx.invoiceNumber || "INV-2026-XXX";

  if (ctx.toolName === "issue_invoice_and_payment_link") {
    return [
      {
        id: "wa-invoice-formal",
        label: "Formal + Rincian",
        body: [
          `Halo *${client}* 👋`,
          ``,
          `Invoice resmi dari *KawalDeal Studio* telah diterbitkan:`,
          `• *Proyek:* ${project}`,
          `• *Nominal:* ${total}`,
          `• *Jatuh Tempo:* ${due}`,
          ``,
          `Dokumen PDF sudah dikirim ke email Anda, dan tautan pembayaran Midtrans siap digunakan. Terima kasih!`,
        ].join("\n"),
      },
      {
        id: "wa-invoice-short",
        label: "Ringkas & Sopan",
        body: `Halo ${client}, izin menginfokan bahwa invoice untuk *${project}* sebesar *${total}* (jatuh tempo ${due}) sudah kami kirimkan via email lengkap dengan link bayar Midtrans. Mohon dicek ya, terima kasih! 🙏`,
      },
    ];
  }

  if (ctx.toolName === "send_overdue_followup") {
    return [
      {
        id: "wa-overdue-pro",
        label: "Pengingat Sopan",
        body: [
          `Halo *${client}*,`,
          ``,
          `Izin mengingatkan secara sopan untuk penyelesaian invoice *${invNo}* (${project}) yang telah melewati jatuh tempo.`,
          ctx.paymentUrl ? `\nLink pembayaran Midtrans:\n${ctx.paymentUrl}` : ``,
          ``,
          `Jika sudah melakukan pembayaran, mohon infokan ya agar langsung kami perbarui. Terima kasih! 🙏`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
      {
        id: "wa-overdue-firm",
        label: "Pengingat Tegas",
        body: [
          `Halo *${client}*,`,
          ``,
          `Menindaklanjuti invoice *${invNo}* yang sudah jatuh tempo, mohon konfirmasi jadwal pembayarannya hari ini agar progres proyek tetap berjalan lancar.`,
          ctx.paymentUrl ? `\nLink bayar: ${ctx.paymentUrl}` : ``,
          ``,
          `Terima kasih atas kerja samanya.`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];
  }

  // Default: Quotation
  return [
    {
      id: "wa-quo-formal",
      label: "Formal + Rincian",
      body: [
        `Halo *${client}* 👋`,
        ``,
        `Penawaran resmi untuk *${project}* dari *KawalDeal Studio* sudah kami kirimkan ke email Anda (lengkap dengan PDF Quotation).`,
        ``,
        itemsBlock
          ? `*Ringkasan Termin:*\n${itemsBlock}\n*Total:* ${total}`
          : `*Total Estimasi:* ${total}`,
        ``,
        `Silakan ditinjau ya, apabila ada yang ingin disesuaikan bisa langsung balas pesan ini. Terima kasih!`,
      ].join("\n"),
    },
    {
      id: "wa-quo-short",
      label: "Ringkas & Ramah",
      body: `Halo ${client}! Penawaran *${project}* sebesar *${total}* sudah kami kirim ke email lengkap dengan PDF Quotation-nya ya. Kabari kami kalau sudah cocok atau ada yang mau didiskusikan! 🙌`,
    },
  ];
}
