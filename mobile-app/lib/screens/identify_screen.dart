import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/api_client.dart';
import '../models/pet.dart';
import '../services/professional_access.dart';
import 'pet_detail_screen.dart';

class IdentifyScreen extends StatefulWidget {
  const IdentifyScreen(
      {super.key,
      required this.api,
      required this.pets,
      required this.professional});
  final ApiClient api;
  final List<Pet> pets;
  final bool professional;
  @override
  State<IdentifyScreen> createState() => _IdentifyState();
}

class _IdentifyState extends State<IdentifyScreen> {
  final chip = TextEditingController(), token = TextEditingController();
  String? error;
  bool busy = false;
  @override
  void dispose() {
    chip.dispose();
    token.dispose();
    super.dispose();
  }

  Future<void> _scan() async {
    final raw = await Navigator.push<String>(
        context, MaterialPageRoute(builder: (_) => const _Scanner()));
    if (!mounted || raw == null) return;
    if (validGrant(raw)) {
      token.text = raw;
    } else if (validChip(raw)) {
      chip.text = raw;
    } else {
      setState(() => error = 'QR incompatível.');
    }
  }

  Future<void> _find() async {
    final id = chip.text.trim(), code = token.text.trim();
    if (busy) return;
    if ((id.isEmpty && code.isEmpty) || (id.isNotEmpty && !validChip(id))) {
      setState(() => error = 'O microchip deve ter 15 dígitos.');
      return;
    }
    if (code.isEmpty) {
      final pet = widget.pets.where((p) => p.microchip == id).firstOrNull;
      if (pet == null) {
        setState(() => error = 'Nenhum animal autorizado nesta conta.');
        return;
      }
      Navigator.pushReplacement(
          context,
          MaterialPageRoute(
              builder: (_) => PetDetailScreen(api: widget.api, pet: pet)));
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final access = await ProfessionalAccess.open(widget.api, code, id);
      if (!mounted) return;
      token.clear();
      Navigator.pushReplacement(
          context,
          MaterialPageRoute(
              builder: (_) => ProfessionalRecordScreen(access: access)));
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => error = e.statusCode == 403
            ? 'Verifique o código, o microchip e as permissões. Um acesso encerrado exige um novo QR.'
            : e.message);
      }
    } catch (_) {
      if (mounted) {
        setState(() => error = 'Não foi possível conferir a autorização.');
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Identificar animal')),
      body: SafeArea(
          child: ListView(padding: const EdgeInsets.all(20), children: [
        Text(
            widget.professional
                ? 'Acesso veterinário'
                : 'Buscar nos meus animais',
            style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: 12),
        const Text(
            'O número impresso identifica o animal. A câmera lê o QR Code. Para ler o chip implantado é preciso um leitor externo.'),
        const SizedBox(height: 20),
        TextField(
            controller: chip,
            keyboardType: TextInputType.number,
            decoration:
                const InputDecoration(labelText: 'Microchip • 15 dígitos')),
        if (widget.professional) ...[
          const SizedBox(height: 16),
          const Text(
              'Para abrir o prontuário compartilhado use a autorização do responsável. O número do chip é opcional para conferir a identificação.'),
          const SizedBox(height: 16),
          TextField(
              controller: token,
              enableSuggestions: false,
              autocorrect: false,
              obscureText: true,
              decoration:
                  const InputDecoration(labelText: 'Digite ou cole o código')),
          OutlinedButton.icon(
              onPressed: busy ? null : _scan,
              icon: const Icon(Icons.qr_code_scanner),
              label: const Text('Ler QR Code'))
        ],
        const SizedBox(height: 12),
        if (error != null)
          Text(error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error)),
        if (busy) const LinearProgressIndicator(),
        FilledButton(
            onPressed: busy ? null : _find, child: const Text('Consultar'))
      ])));
}

class _Scanner extends StatefulWidget {
  const _Scanner();
  @override
  State<_Scanner> createState() => _ScannerState();
}

class _ScannerState extends State<_Scanner> {
  bool _done = false;
  final _scanner = MobileScannerController(
      formats: [BarcodeFormat.qrCode], returnImage: false);
  @override
  void dispose() {
    _scanner.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Ler QR Code')),
      body: MobileScanner(
          controller: _scanner,
          errorBuilder: (context, error) => const Center(
              child: Text(
                  'Câmera indisponível. Confira a permissão ou volte para digitar o código.')),
          onDetect: (capture) {
            final value = capture.barcodes.firstOrNull?.rawValue;
            if (!_done && mounted && value != null) {
              _done = true;
              Navigator.pop(context, value);
            }
          }));
}
