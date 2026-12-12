import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import '../core/offline_store.dart';
import '../models/clinical_models.dart';
import '../models/pet.dart';

class PdfExportService {
  static String clean(String text) => text
      .replaceAll(
          RegExp(
              r'https?://\S+|Bearer\s+\S+|\b[A-Za-z0-9_-]{43}\b|\beyJ[\w-]+\.[\w-]+\.[\w-]+',
              caseSensitive: false),
          '[omitido]')
      .replaceAllMapped(RegExp(r'\S{55}'), (m) => '${m[0]} ');
  static String date(DateTime d) =>
      DateFormat('dd/MM/yyyy HH:mm').format(d.toLocal());
  static String? stamp(dynamic raw) {
    final d = DateTime.tryParse(raw?.toString() ?? '');
    return d == null ? null : date(d);
  }

  Future<Uint8List> generate(Pet pet, ClinicalSnapshot copy,
      {required bool offline, Uint8List? photo, DateTime? at}) async {
    if (pet.id != copy.petId) throw ArgumentError('Prontuário incompatível');
    final now = at ?? DateTime.now();
    final font = pw.Font.ttf(
        await rootBundle.load('assets/fonts/LiberationSans-Regular.ttf'));
    final bold = pw.Font.ttf(
        await rootBundle.load('assets/fonts/LiberationSans-Bold.ttf'));
    final doc = pw.Document(
        theme: pw.ThemeData.withFont(base: font, bold: bold),
        title: 'Prontuário veterinário');
    final green = PdfColor.fromHex('#205440');
    final red = PdfColor.fromHex('#952921');
    final rows = <pw.Widget>[];
    void heading(String title, {bool alert = false}) {
      rows.add(pw.NewPage(freeSpace: 64));
      rows.add(pw.Container(
          width: double.infinity,
          margin: const pw.EdgeInsets.only(top: 12, bottom: 6),
          padding: const pw.EdgeInsets.symmetric(horizontal: 8, vertical: 5),
          color: alert ? red : green,
          child: pw.Text(title,
              style: pw.TextStyle(
                  font: bold, fontSize: 12, color: PdfColors.white))));
    }

    void line(String label, Object? value, {bool strong = false}) {
      if (value == null || value.toString().trim().isEmpty) return;
      final text = clean('${label.isEmpty ? "" : "$label: "}$value');
      for (final part in RegExp(r'.{1,380}(?:\s|$)|.{1,380}', dotAll: true)
          .allMatches(text)) {
        for (final group
            in RegExp(r'(?:[^\n]*\n?){1,12}').allMatches(part[0]!)) {
          final str = group[0]!.trim();
          if (str.isNotEmpty) {
            rows.add(pw.Padding(
                padding: const pw.EdgeInsets.only(bottom: 3),
                child: pw.Text(str,
                    style: pw.TextStyle(
                        font: strong ? bold : font,
                        fontSize: 10.5,
                        lineSpacing: 1.8))));
          }
        }
      }
    }

    rows.add(pw.Row(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
      pw.Expanded(
          child: pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
            pw.Text(clean(pet.name),
                style: pw.TextStyle(font: bold, fontSize: 21, color: green),
                maxLines: 3),
            pw.Text(
                clean([pet.speciesName, pet.breed, pet.sex, pet.coat]
                    .whereType<String>()
                    .where((s) => s.isNotEmpty)
                    .join(' • ')),
                maxLines: 5),
          ])),
      if (photo != null)
        pw.Image(pw.MemoryImage(photo),
            width: 74, height: 70, fit: pw.BoxFit.contain),
    ]));
    line('Microchip', pet.microchip);
    final born = pet.birthDate;
    if (born != null) {
      final months = (now.year - born.year) * 12 +
          now.month -
          born.month -
          (now.day < born.day ? 1 : 0);
      line('Nascimento', DateFormat('dd/MM/yyyy').format(born));
      if (months >= 0) {
        line('Idade', '${months ~/ 12} ano(s) e ${months % 12} mês(es)');
      }
    }
    final lastWeight =
        copy.records.where((r) => r.values['weightKg'] != null).firstOrNull;
    if (lastWeight != null) {
      line('Último peso',
          '${lastWeight.values["weightKg"]} kg em ${date(lastWeight.occurredAt)}');
    }
    line('Última sincronização', date(copy.savedAt));
    if (offline) {
      line('', 'Cópia offline. Os dados podem estar desatualizados.',
          strong: true);
    }
    if (!copy.documentsAvailable) {
      line('', 'Lista de exames indisponível. Documento parcial.',
          strong: true);
    }
    if (copy.hasPhoto && photo == null) {
      line('', 'Fotografia indisponível nesta cópia.');
    }
    final active = copy.allergies.where((a) => a.active);
    heading('Alergias ativas', alert: active.isNotEmpty);
    if (active.isEmpty) line('', 'Sem alergia ativa registrada nesta cópia.');
    for (final a in active) {
      line(severityLabel(a.severity), a.allergen, strong: true);
      line('Reação', a.reaction);
    }
    line('Condições crônicas informadas pelo responsável',
        pet.chronicConditions);
    heading('Histórico de atendimentos');
    if (copy.records.isEmpty) line('', 'Sem atendimento registrado.');
    for (final r in copy.records) {
      rows.add(pw.NewPage(freeSpace: 46));
      line(date(r.occurredAt), '${r.type} • versão ${r.currentVersion}',
          strong: true);
      line('Profissional', r.professional);
      for (final entry in examLabels.entries) {
        line(entry.value, r.values[entry.key]);
      }
      if (r.followUpAt != null) line('Retorno', date(r.followUpAt!));
    }
    heading('Prescrições e vigência');
    if (copy.prescriptions.isEmpty) line('', 'Sem prescrição registrada.');
    for (final r in copy.prescriptions) {
      final status = r.endsAt?.isBefore(now) == true
          ? 'Encerrada'
          : r.startsAt?.isAfter(now) == true
              ? 'Programada'
              : r.startsAt == null || r.endsAt == null
                  ? 'Vigência incompleta'
                  : 'Ativa';
      line(status, r.medication, strong: true);
      line('Prescrita em', date(r.prescribedAt));
      line('Profissional', r.professional);
      line(
          'Dosagem e frequência',
          [r.dosage, r.administrationRoute, r.frequency, r.duration]
              .whereType<String>()
              .join(' • '));
      if (r.startsAt != null) line('Início', date(r.startsAt!));
      if (r.endsAt != null) line('Término', date(r.endsAt!));
      if (r.intervalMinutes != null) {
        line('Intervalo', '${r.intervalMinutes} minutos');
      }
      line('Orientações', r.instructions);
    }
    heading('Carteira de vacinação');
    if (copy.vaccinations.isEmpty) line('', 'Sem vacinação registrada.');
    for (final v in copy.vaccinations) {
      line(stamp(v['dateAdministered']) ?? 'Aplicação', v['vaccineName'],
          strong: true);
      line('Fabricante', v['manufacturer']);
      line('Lote', v['batchNumber']);
      line('Profissional', v['veterinarian']?['name']);
      line('Próxima dose', stamp(v['nextDueDate']));
    }
    heading('Exames e documentos cadastrados');
    if (copy.exams.isEmpty) {
      line(
          '',
          copy.documentsAvailable
              ? 'Sem exames registrados.'
              : 'Lista indisponível.');
    }
    for (final item in copy.exams) {
      line(stamp(item['createdAt']) ?? 'Exame', item['fileName']);
    }
    doc.addPage(pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        maxPages: 1000,
        margin: const pw.EdgeInsets.fromLTRB(42, 35, 42, 35),
        header: (c) => pw.Container(
            margin: const pw.EdgeInsets.only(bottom: 16),
            padding: const pw.EdgeInsets.only(bottom: 7),
            decoration: pw.BoxDecoration(
                border: pw.Border(bottom: pw.BorderSide(color: green))),
            child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Text('Universal Pet Health Record',
                      style:
                          pw.TextStyle(font: bold, color: green, fontSize: 13)),
                  pw.Text('Gerado em ${date(now)}',
                      style: const pw.TextStyle(fontSize: 9))
                ])),
        footer: (c) => pw.Padding(
            padding: const pw.EdgeInsets.only(top: 12),
            child: pw.Row(
                mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                children: [
                  pw.Text(
                      'Confidencial • Uso autorizado${offline ? " • Cópia offline" : ""}',
                      style: const pw.TextStyle(fontSize: 9)),
                  pw.Text('${c.pageNumber} / ${c.pagesCount}',
                      style: const pw.TextStyle(fontSize: 9))
                ])),
        build: (_) => rows));
    return doc.save();
  }
}
