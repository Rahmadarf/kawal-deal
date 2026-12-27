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
        label: "Ringkas & Sopan",
        subject: `Tagihan ${project} — KawalDeal Studio`,
        body: [
          `Yth. ${client},`,
          ``,
          `Kami menginformasikan bahwa invoice untuk proyek ${project} sebesar ${total} dengan jatuh tempo ${due} telah diterbitkan.`,
          ``,
          `Dokumen PDF telah terlampir pada email ini dan tautan pembayaran Midtrans siap digunakan. Silakan hubungi kami apabila ada hal yang perlu dikonfirmasi.`,
          ``,
          `Terima kasih atas kerja samanya.`,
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
      label: "Ringkas & Sopan",
      subject: `Proposal & Penawaran ${project}`,
      body: [
        `Yth. ${client},`,
        ``,
        `Terima kasih atas kesempatan diskusi terkait proyek ${project}. Kami telah menyiapkan estimasi biaya sebesar ${total}${
          itemsBlock ? ` dengan rincian termin:\n${itemsBlock}` : ""
        }.`,
        ``,
        `Dokumen PDF Quotation telah terlampir pada email ini. Silakan ditinjau terlebih dahulu, dan beri tahu kami apabila ada poin yang ingin disesuaikan.`,
        ``,
        `Hormat kami,`,
        `KawalDeal Studio`,
      ].join("\n"),
    },
  ];
}

export function getWhatsAppTemplates(ctx: TemplateContext): MessageTemplate[] {
  const client = ctx.clientName || "Bapak/Ibu";
  const project = ctx.projectTitle || "Proyek Digital";
  const total = formatIDR(ctx.totalIDR);
  const due = ctx.dueDate ? formatDateID(ctx.dueDate) : "sesuai kesepakatan";
  const itemsBlock = formatItemsLines(ctx.items);
  const invNo = ctx.invoiceNumber || "INV-2026-XXX";

  if (ctx.toolName === "issue_invoice_and_payment_link") {
    return [
      {
        id: "wa-invoice-formal",
        label: "Formal & Terstruktur",
        body: [
          `*KAWALDEAL STUDIO — INVOICE RESMI*`,
          ``,
          `Yth. *${client}*,`,
          `Terima kasih atas kerja samanya. Bersama pesan ini kami informasikan bahwa invoice resmi telah diterbitkan dengan rincian:`,
          ``,
          `• *Proyek:* ${project}`,
          `• *Total Tagihan:* ${total}`,
          `• *Jatuh Tempo:* ${due}`,
          ``,
          `Dokumen PDF Invoice telah kami kirimkan ke email Anda. Pembayaran dapat dilakukan langsung melalui tautan Midtrans yang disertakan.`,
          ``,
          `Hormat kami,`,
          `*KawalDeal Studio*`,
        ].join("\n"),
      },
      {
        id: "wa-invoice-short",
        label: "Ringkas & Sopan",
        body: [
          `Yth. *${client}*,`,
          ``,
          `Kami menginformasikan bahwa invoice untuk *${project}* sebesar *${total}* (jatuh tempo *${due}*) telah dikirimkan melalui email beserta tautan pembayaran Midtrans.`,
          ``,
          `Apabila ada pertanyaan, silakan membalas pesan ini. Terima kasih.`,
          `— *KawalDeal Studio*`,
        ].join("\n"),
      },
    ];
  }

  if (ctx.toolName === "send_overdue_followup") {
    return [
      {
        id: "wa-overdue-pro",
        label: "Sopan & Profesional",
        body: [
          `*KAWALDEAL STUDIO — PENGINGAT TAGIHAN*`,
          ``,
          `Yth. *${client}*,`,
          `Kami ingin mengingatkan secara sopan bahwa invoice *${invNo}* untuk proyek *${project}* telah melewati tanggal jatuh tempo.`,
          ctx.paymentUrl ? `\n*Tautan Pembayaran Midtrans:*\n${ctx.paymentUrl}` : ``,
          ``,
          `Apabila pembayaran telah dilakukan, mohon abaikan pesan ini atau kirimkan bukti transfer agar statusnya segera kami perbarui.`,
          ``,
          `Terima kasih atas perhatian dan kerja samanya.`,
          `*KawalDeal Studio*`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
      {
        id: "wa-overdue-firm",
        label: "Tegas (Jatuh Tempo)",
        body: [
          `*KAWALDEAL STUDIO — TINDAK LANJUT INVOICE*`,
          ``,
          `Yth. *${client}*,`,
          `Menindaklanjuti pemberitahuan sebelumnya, kami mencatat invoice *${invNo}* hingga saat ini belum terselesaikan.`,
          ``,
          `Mohon konfirmasi jadwal penyelesaian pembayaran dalam 2×24 jam agar tahapan pengerjaan proyek dapat berjalan tanpa penundaan.`,
          ctx.paymentUrl ? `\n*Tautan Pembayaran:*\n${ctx.paymentUrl}` : ``,
          ``,
          `Terima kasih atas kerja samanya.`,
          `*KawalDeal Studio*`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ];
  }

  return [
    {
      id: "wa-quo-formal",
      label: "Formal & Terstruktur",
      body: [
        `*KAWALDEAL STUDIO — PENAWARAN RESMI*`,
        ``,
        `Yth. *${client}*,`,
        `Terima kasih telah menghubungi KawalDeal Studio. Penawaran resmi untuk *${project}* telah kami kirimkan ke email Anda lengkap dengan dokumen PDF Quotation.`,
        ``,
        itemsBlock
          ? `*Rincian Termin Pembayaran:*\n${itemsBlock}\n*Total Estimasi:* ${total}`
          : `*Total Estimasi:* ${total}`,
        ``,
        `Silakan ditinjau terlebih dahulu. Apabila rincian sudah sesuai atau ada hal yang perlu didiskusikan, silakan membalas pesan ini.`,
        ``,
        `Hormat kami,`,
        `*KawalDeal Studio*`,
      ].join("\n"),
    },
    {
      id: "wa-quo-short",
      label: "Ringkas & Sopan",
      body: [
        `Yth. *${client}*,`,
        ``,
        `Penawaran resmi untuk *${project}* dengan estimasi *${total}* telah kami kirimkan ke email Anda beserta lampiran PDF Quotation.`,
        ``,
        `Silakan ditinjau dan kabari kami apabila sudah siap untuk melangkah ke tahap berikutnya. Terima kasih.`,
        `— *KawalDeal Studio*`,
      ].join("\n"),
    },
  ];
}
