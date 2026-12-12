import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:printing/printing.dart';

class PdfScreen extends StatefulWidget {
  const PdfScreen({super.key, required this.bytes});
  final Uint8List bytes;
  @override
  State<PdfScreen> createState() => _PdfState();
}

class _PdfState extends State<PdfScreen> {
  bool busy = false;
  bool canPrint = false;
  @override
  void initState() {
    super.initState();
    _info();
  }

  Future<void> _info() async {
    try {
      final info = await Printing.info();
      if (mounted) setState(() => canPrint = info.canPrint);
    } catch (_) {}
  }

  Future<void> _export(String action) async {
    if (busy) return;
    final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
                title: Text('$action prontuário?'),
                content: const Text(
                    'O arquivo contém dados clínicos confidenciais. A cópia ficará fora do controle de acesso do aplicativo.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(c, false),
                      child: const Text('Cancelar')),
                  FilledButton(
                      onPressed: () => Navigator.pop(c, true),
                      child: Text(action))
                ]));
    if (ok != true || !mounted) return;
    setState(() => busy = true);
    const name = 'prontuario-veterinario.pdf';
    try {
      if (action == 'Compartilhar') {
        final box = context.findRenderObject() as RenderBox;
        await Printing.sharePdf(
            bytes: widget.bytes,
            filename: name,
            bounds: box.localToGlobal(Offset.zero) & box.size);
      } else if (action == 'Salvar') {
        await FilePicker.platform.saveFile(
            fileName: name,
            bytes: widget.bytes,
            type: FileType.custom,
            allowedExtensions: ['pdf']);
      } else {
        await Printing.layoutPdf(name: name, onLayout: (_) => widget.bytes);
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Não foi possível concluir a exportação.')));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Prévia do prontuário')),
      body: SafeArea(
          child: Column(children: [
        Expanded(
            child: PdfPreview(
                build: (_) => widget.bytes,
                allowPrinting: false,
                allowSharing: false,
                useActions: false,
                canChangeOrientation: false,
                canChangePageFormat: false,
                canDebug: false)),
        if (busy) const LinearProgressIndicator(),
        Wrap(alignment: WrapAlignment.center, children: [
          for (final label in [
            'Salvar',
            'Compartilhar',
            if (canPrint) 'Imprimir'
          ])
            TextButton(
                onPressed: busy ? null : () => _export(label),
                child: Text(label))
        ])
      ])));
}
