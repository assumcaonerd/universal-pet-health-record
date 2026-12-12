import 'dart:typed_data';
import 'package:connectivity_plus/connectivity_plus.dart';
import '../services/notification_service.dart';
import '../services/document_service.dart';
import '../services/pdf_export_service.dart';
import 'pdf_screen.dart';
import 'dart:async';
import '../services/professional_access.dart';
import 'medical_record_form_screen.dart';
import 'vaccination_form_screen.dart';
import 'prescription_form_screen.dart';
import 'adherence_screen.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../core/api_client.dart';
import '../core/offline_store.dart';
import '../models/clinical_models.dart';
import '../models/pet.dart';
import '../services/clinical_service.dart';
import 'allergy_form_screen.dart';
import 'clinical_documents_screen.dart';
import 'pet_edit_screen.dart';
import 'pet_share_screen.dart';

part 'professional_record.dart';

class PetDetailScreen extends StatefulWidget {
  const PetDetailScreen({super.key, required this.api, required this.pet});
  final ApiClient api;
  final Pet pet;

  @override
  State<PetDetailScreen> createState() => _PetDetailScreenState();
}

class _PetDetailScreenState extends State<PetDetailScreen> {
  late final ClinicalService _clinical = ClinicalService(widget.api);
  final OfflineStore _offline = OfflineStore();
  bool _loading = false, _canUseCopy = true, _exporting = false;
  ClinicalSnapshot? _snapshot;
  Uint8List? _photo;
  StreamSubscription<List<ConnectivityResult>>? _network;
  @override
  void dispose() {
    _network?.cancel();
    super.dispose();
  }

  Future<void> _export() async {
    final copy = _snapshot;
    if (copy == null || _exporting || _loading) return;
    setState(() => _exporting = true);
    try {
      final bytes = await PdfExportService()
          .generate(widget.pet, copy, offline: _offlineClinical, photo: _photo);
      if (!mounted || !_offline.active) return;
      await Navigator.push(
          context, MaterialPageRoute(builder: (_) => PdfScreen(bytes: bytes)));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Não foi possível gerar o PDF desta cópia.')));
      }
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  bool _offlineClinical = false;
  DateTime? _cachedAt;
  List<dynamic> _vaccinations = const [];
  List<Prescription> _prescriptions = const [];
  List<Allergy> _allergies = const [];
  List<MedicalRecord> _records = const [];
  final Map<String, String> _errors = {};

  @override
  void initState() {
    super.initState();
    _loadAll();
    _network = Connectivity().onConnectivityChanged.listen((results) {
      if (mounted &&
          _offlineClinical &&
          !results.contains(ConnectivityResult.none)) {
        _loadAll();
      }
    });
  }

  Future<void> _loadAll() async {
    if (!mounted || _loading || !_offline.active) return;
    _canUseCopy = true;
    _snapshot = null;
    try {
      if (mounted) {
        setState(() {
          _loading = true;
          _errors.clear();
        });
      }
      await Future.wait([
        _loadVaccinations(),
        _loadPrescriptions(),
        _loadAllergies(),
        _loadRecords()
      ]);

      if (!_offline.active || !mounted) return;
      if (_errors.isEmpty) {
        List<Map<String, dynamic>>? docs;
        Map<String, dynamic>? image;
        _photo = null;
        try {
          docs = List<Map<String, dynamic>>.from(
              await widget.api.getList('/pets/${widget.pet.id}/attachments'));
          image = docs.where((d) => d['isPetPhoto'] == true).firstOrNull;
          if (image != null) {
            _photo = await DocumentService(widget.api).photoBytes(widget.pet.id,
                image['id'] as String, image['sha256'] as String);
          }
        } catch (_) {/* Keep partial export explicitly labelled. */}
        if (!mounted || !_offline.active) return;
        final snapshot = ClinicalSnapshot(
          petId: widget.pet.id,
          savedAt: DateTime.now(),
          documentsAvailable: docs != null,
          hasPhoto: image != null,
          exams: [
            if (docs != null)
              for (final doc in docs)
                if (doc['isPetPhoto'] != true)
                  {'fileName': doc['fileName'], 'createdAt': doc['createdAt']}
          ],
          vaccinations: _vaccinations
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList(),
          prescriptions: _prescriptions,
          allergies: _allergies,
          records: _records,
        );
        await _offline.saveClinicalSnapshot(snapshot);
        _snapshot = snapshot;
        unawaited(NotificationService().refresh(_offline));
        _offlineClinical = false;
        _cachedAt = snapshot.savedAt;
      } else if (_canUseCopy) {
        _offlineClinical = true;
        final snapshot = await _offline.loadClinicalSnapshot(widget.pet.id);
        if (snapshot != null) {
          _snapshot = snapshot;
          if (_errors.containsKey('vaccinations')) {
            _vaccinations = snapshot.vaccinations;
          }
          if (_errors.containsKey('prescriptions')) {
            _prescriptions = snapshot.prescriptions;
          }
          if (_errors.containsKey('allergies')) _allergies = snapshot.allergies;
          if (_errors.containsKey('records')) _records = snapshot.records;
          _errors.clear();
          _offlineClinical = true;
          _cachedAt = snapshot.savedAt;
        }
      } else {
        _offlineClinical = false;
        _photo = null;
        _allergies = [];
        _records = [];
        _prescriptions = [];
        _vaccinations = [];
        await _offline.clearClinicalSnapshot(widget.pet.id);
        for (final name in [
          'allergies',
          'records',
          'vaccinations',
          'prescriptions'
        ]) {
          _errors[name] = 'Acesso indisponível. Atualize o prontuário.';
        }
      }
    } catch (_) {
      if (mounted) {
        _errors['records'] = 'Falha ao carregar o prontuário. Tente novamente.';
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadVaccinations() async {
    try {
      _vaccinations =
          await widget.api.getList('/pets/${widget.pet.id}/vaccinations');
    } on ApiException catch (e) {
      if (!e.transient) _canUseCopy = false;
      _errors['vaccinations'] = e.message;
    }
  }

  Future<void> _loadPrescriptions() async {
    try {
      _prescriptions = await _clinical.prescriptions(widget.pet.id);
    } on ApiException catch (e) {
      if (!e.transient) _canUseCopy = false;
      _errors['prescriptions'] = e.message;
    }
  }

  Future<void> _loadAllergies() async {
    try {
      _allergies = await _clinical.allergies(widget.pet.id);
    } on ApiException catch (e) {
      if (!e.transient) _canUseCopy = false;
      _errors['allergies'] = e.message;
    }
  }

  Future<void> _loadRecords() async {
    try {
      _records = await _clinical.medicalRecords(widget.pet.id);
    } on ApiException catch (e) {
      if (!e.transient) _canUseCopy = false;
      _errors['records'] = e.message;
    }
  }

  Future<void> _edit() async {
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(
        builder: (_) => PetEditScreen(api: widget.api, pet: widget.pet)));
    if (changed == true && mounted) Navigator.of(context).pop(true);
  }

  Future<void> _share() async {
    await Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => PetShareScreen(api: widget.api, pet: widget.pet)));
  }

  Future<void> _documents() async {
    await Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => ClinicalDocumentsScreen(
            api: widget.api, pet: widget.pet, records: _records)));
    if (mounted) await _loadAll();
  }

  Future<void> _addAllergy() async {
    if (_offlineClinical) {
      _needConnection('registrar uma nova alergia');
      return;
    }
    final changed = await Navigator.of(context).push<bool>(MaterialPageRoute(
        builder: (_) =>
            AllergyFormScreen(api: widget.api, petId: widget.pet.id)));
    if (changed == true) await _loadAllergiesAndCache();
  }

  Future<void> _loadAllergiesAndCache() async {
    await _loadAll();
  }

  void _needConnection(String action) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(
            'É necessário estar online para $action. Os dados clínicos salvos continuam disponíveis para consulta.')));
  }

  Future<void> _deactivateAllergy(Allergy allergy) async {
    if (_offlineClinical) {
      _needConnection('alterar o estado de uma alergia');
      return;
    }
    final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
                title: const Text('Marcar alergia como inativa?'),
                content: Text(
                    'O registro de ${allergy.allergen} continuará no histórico.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Cancelar')),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: const Text('Desativar'))
                ]));
    if (confirmed != true) return;
    try {
      await _clinical.deactivateAllergy(widget.pet.id, allergy.id);
      await _loadAll();
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  Future<void> _delete() async {
    final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
                title: const Text('Excluir pet?'),
                content: Text(
                    'Apenas um cadastro sem histórico clínico pode ser excluído. Esta ação não pode ser desfeita.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Cancelar')),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: const Text('Excluir'))
                ]));
    if (confirmed != true) return;
    try {
      await widget.api.delete('/pets/${widget.pet.id}');
      await _offline.clearClinicalSnapshot(widget.pet.id);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  String _dateValue(dynamic value) {
    if (value is! String) return 'Data não informada';
    final parsed = DateTime.tryParse(value);
    return parsed == null ? 'Data não informada' : _date(parsed);
  }

  String _date(DateTime value) =>
      DateFormat('dd/MM/yyyy').format(value.toLocal());
  String _dateTime(DateTime value) =>
      DateFormat('dd/MM/yyyy HH:mm').format(value.toLocal());

  @override
  Widget build(BuildContext context) {
    final pet = widget.pet;
    final activeAllergies = _allergies.where((a) => a.active).toList();
    final inactiveAllergies = _allergies.where((a) => !a.active).toList();
    return Scaffold(
      appBar: AppBar(title: Text(pet.name), actions: [
        IconButton(
            onPressed: _offlineClinical
                ? () => _needConnection('abrir exames e documentos')
                : _documents,
            tooltip: 'Exames e documentos',
            icon: const Icon(Icons.folder_copy_outlined)),
        IconButton(
            onPressed: _offlineClinical
                ? () => _needConnection('gerar um compartilhamento temporário')
                : _share,
            tooltip: 'Compartilhar prontuário',
            icon: const Icon(Icons.qr_code_2)),
        IconButton(
            onPressed: _loadAll,
            tooltip: 'Atualizar prontuário',
            icon: const Icon(Icons.refresh)),
        PopupMenuButton<String>(
            onSelected: (value) {
              if (value == 'edit') _edit();
              if (value == 'delete') _delete();
            },
            itemBuilder: (_) => const [
                  PopupMenuItem(value: 'edit', child: Text('Editar cadastro')),
                  PopupMenuItem(value: 'delete', child: Text('Excluir pet'))
                ]),
      ]),
      body: RefreshIndicator(
          onRefresh: _loadAll,
          child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 40),
              children: [
                if (_offlineClinical)
                  Card(
                      child: ListTile(
                          leading: const Icon(Icons.cloud_off),
                          title: const Text('Prontuário em modo offline'),
                          subtitle: Text(_cachedAt == null
                              ? 'Exibindo cópia protegida salva neste aparelho.'
                              : 'Cópia protegida salva em ${_dateTime(_cachedAt!)}. Alterações clínicas exigem conexão.'))),
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(children: [
                                if (_photo != null)
                                  CircleAvatar(
                                      radius: 32,
                                      backgroundImage: MemoryImage(_photo!))
                                else
                                  CircleAvatar(
                                      radius: 32,
                                      child: Icon(
                                          pet.species == 'CAT'
                                              ? Icons.cruelty_free
                                              : Icons.pets,
                                          size: 32)),
                                const SizedBox(width: 16),
                                Expanded(
                                    child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                      Text(pet.name,
                                          style: Theme.of(context)
                                              .textTheme
                                              .headlineSmall),
                                      Text([
                                        pet.speciesName,
                                        if (pet.breed != null) pet.breed
                                      ].join(' • '))
                                    ]))
                              ]),
                              const SizedBox(height: 20),
                              _InfoRow(
                                  label: 'Microchip',
                                  value: pet.microchip ?? 'Não informado'),
                              _InfoRow(
                                  label: 'Nascimento',
                                  value: pet.birthDate == null
                                      ? 'Não informado'
                                      : DateFormat('dd/MM/yyyy')
                                          .format(pet.birthDate!)),
                              _InfoRow(
                                  label: 'Versão do cadastro',
                                  value: '${pet.version}'),
                              if (pet.sex?.isNotEmpty == true)
                                _InfoRow(label: 'Sexo', value: pet.sex!),
                              if (pet.coat?.isNotEmpty == true)
                                _InfoRow(label: 'Pelagem', value: pet.coat!),
                              if (pet.chronicConditions?.isNotEmpty == true)
                                _ClinicalText(
                                    label:
                                        'Condições informadas pelo responsável',
                                    value: pet.chronicConditions!),
                              if (_cachedAt != null)
                                _InfoRow(
                                    label: 'Última sincronização',
                                    value: _dateTime(_cachedAt!)),
                              if (_snapshot != null)
                                OutlinedButton.icon(
                                    onPressed: _exporting ? null : _export,
                                    icon: const Icon(
                                        Icons.picture_as_pdf_outlined),
                                    label: Text(_exporting
                                        ? 'Gerando…'
                                        : 'Exportar prontuário em PDF')),
                            ]))),
                if (_loading)
                  const Padding(
                      padding: EdgeInsets.symmetric(vertical: 18),
                      child: LinearProgressIndicator()),
                const SizedBox(height: 12),
                _SectionHeader(
                    title: 'Alergias',
                    icon: Icons.warning_amber_rounded,
                    actionLabel: _offlineClinical ? null : 'Registrar',
                    onAction: _offlineClinical ? null : _addAllergy),
                if (_errors['allergies'] != null)
                  _ErrorCard(message: _errors['allergies']!)
                else if (activeAllergies.isEmpty)
                  const _EmptyCard(text: 'Nenhuma alergia ativa registrada.')
                else
                  ...activeAllergies.map((allergy) => Card(
                      color: const {'LIFE_THREATENING', 'SEVERE'}.contains(allergy.severity)
                          ? Theme.of(context).colorScheme.errorContainer
                          : null,
                      child: ListTile(
                          leading: CircleAvatar(
                              child: Icon(
                                  allergy.severity == 'LIFE_THREATENING' || allergy.severity == 'SEVERE'
                                      ? Icons.priority_high
                                      : Icons.health_and_safety_outlined)),
                          title: Text(allergy.allergen),
                          subtitle: Text(
                              '${severityLabel(allergy.severity)}${allergy.reaction?.isNotEmpty == true ? '\nReação: ${allergy.reaction}' : ''}'),
                          isThreeLine: allergy.reaction?.isNotEmpty == true,
                          trailing: _offlineClinical
                              ? null
                              : PopupMenuButton<String>(
                                  onSelected: (_) => _deactivateAllergy(allergy),
                                  itemBuilder: (_) => const [PopupMenuItem(value: 'deactivate', child: Text('Marcar como inativa'))])))),
                if (inactiveAllergies.isNotEmpty)
                  ExpansionTile(
                      title: Text(
                          'Alergias inativas (${inactiveAllergies.length})'),
                      children: inactiveAllergies
                          .map((a) => ListTile(
                              title: Text(a.allergen),
                              subtitle: Text(
                                  '${severityLabel(a.severity)} • registrada em ${_date(a.createdAt)}')))
                          .toList()),
                const SizedBox(height: 20),
                const _SectionHeader(
                    title: 'Prescrições', icon: Icons.medication_outlined),
                if (_errors['prescriptions'] != null)
                  _ErrorCard(message: _errors['prescriptions']!)
                else if (_prescriptions.isEmpty)
                  const _EmptyCard(text: 'Nenhuma prescrição registrada.')
                else
                  ..._prescriptions.map((rx) => Card(
                          child: ExpansionTile(
                              leading: const CircleAvatar(
                                  child: Icon(Icons.medication)),
                              title: Text(rx.medication),
                              subtitle: Text('${rx.dosage} • ${rx.frequency}'),
                              childrenPadding:
                                  const EdgeInsets.fromLTRB(20, 0, 20, 16),
                              children: [
                            _InfoRow(
                                label: 'Prescrita em',
                                value: _date(rx.prescribedAt)),
                            if (rx.professional != null)
                              _InfoRow(
                                  label: 'Profissional',
                                  value: rx.professional!),
                            if (rx.administrationRoute != null)
                              _InfoRow(
                                  label: 'Via', value: rx.administrationRoute!),
                            if (rx.startsAt != null)
                              _InfoRow(
                                  label: 'Início',
                                  value: _dateTime(rx.startsAt!)),
                            if (rx.endsAt != null)
                              _InfoRow(
                                  label: 'Término',
                                  value: _dateTime(rx.endsAt!)),
                            if (rx.intervalMinutes != null)
                              _InfoRow(
                                  label: 'Intervalo',
                                  value: '${rx.intervalMinutes} min'),
                            if (!_offlineClinical)
                              TextButton(
                                  onPressed: () => Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                          builder: (_) => AdherenceScreen(
                                              api: widget.api,
                                              petId: pet.id,
                                              prescriptionId: rx.id,
                                              medication: rx.medication))),
                                  child: const Text('Consultar adesão')),
                            if (rx.duration?.isNotEmpty == true)
                              _InfoRow(label: 'Duração', value: rx.duration!),
                            if (rx.instructions?.isNotEmpty == true)
                              Align(
                                  alignment: Alignment.centerLeft,
                                  child: Padding(
                                      padding: const EdgeInsets.only(top: 8),
                                      child: Text(
                                          'Orientações: ${rx.instructions}')))
                          ]))),
                const SizedBox(height: 20),
                const _SectionHeader(
                    title: 'Carteira de vacinação',
                    icon: Icons.vaccines_outlined),
                if (_errors['vaccinations'] != null)
                  _ErrorCard(message: _errors['vaccinations']!)
                else if (_vaccinations.isEmpty)
                  const _EmptyCard(text: 'Nenhuma vacina registrada ainda.')
                else
                  ..._vaccinations.map((raw) {
                    final vaccine = raw as Map<String, dynamic>;
                    return Card(
                        child: ListTile(
                            leading:
                                const CircleAvatar(child: Icon(Icons.vaccines)),
                            title: Text(
                                vaccine['vaccineName'] as String? ?? 'Vacina'),
                            subtitle: Text(
                                'Aplicada em ${_dateValue(vaccine['dateAdministered'])}${vaccine["manufacturer"] == null ? "" : "\n${vaccine["manufacturer"]}"}${vaccine["veterinarian"]?["name"] == null ? "" : "\n${vaccine["veterinarian"]["name"]}"}${vaccine['nextDueDate'] != null ? '\nPróxima dose: ${_dateValue(vaccine['nextDueDate'])}' : ''}${vaccine['batchNumber'] != null ? '\nLote: ${vaccine['batchNumber']}' : ''}'),
                            isThreeLine: vaccine['nextDueDate'] != null ||
                                vaccine['batchNumber'] != null));
                  }),
                const SizedBox(height: 20),
                const _SectionHeader(
                    title: 'Histórico clínico',
                    icon: Icons.history_edu_outlined),
                if (_errors['records'] != null)
                  _ErrorCard(message: _errors['records']!)
                else if (_records.isEmpty)
                  const _EmptyCard(
                      text: 'Nenhum atendimento clínico registrado.')
                else
                  ..._records.map((record) => Card(
                          child: ExpansionTile(
                              leading: const CircleAvatar(
                                  child:
                                      Icon(Icons.medical_information_outlined)),
                              title: Text(record.type),
                              subtitle: Text(
                                  '${_date(record.occurredAt)} • versão ${record.currentVersion}'),
                              childrenPadding:
                                  const EdgeInsets.fromLTRB(20, 0, 20, 16),
                              children: [
                            if (record.professional != null)
                              _ClinicalText(
                                  label: 'Profissional',
                                  value: record.professional!),
                            for (final field in record.values.entries)
                              _ClinicalText(
                                  label: examLabels[field.key]!,
                                  value: field.value.toString()),
                            if (record.followUpAt != null)
                              _InfoRow(
                                  label: 'Retorno',
                                  value: _dateTime(record.followUpAt!)),
                            if (record.versions.length > 1)
                              ExpansionTile(
                                  tilePadding: EdgeInsets.zero,
                                  title: Text(
                                      'Histórico de versões (${record.versions.length})'),
                                  children: record.versions.reversed
                                      .map((version) => ListTile(
                                          contentPadding: EdgeInsets.zero,
                                          title: Text(
                                              'Versão ${version.version} • ${_date(version.createdAt)}'),
                                          subtitle: Text(version
                                                      .reason?.isNotEmpty ==
                                                  true
                                              ? version.reason!
                                              : 'Sem justificativa informada')))
                                      .toList())
                          ]))),
              ])),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader(
      {required this.title,
      required this.icon,
      this.actionLabel,
      this.onAction});
  final String title;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(children: [
        Icon(icon),
        const SizedBox(width: 8),
        Expanded(
            child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
        if (onAction != null)
          TextButton.icon(
              onPressed: onAction,
              icon: const Icon(Icons.add),
              label: Text(actionLabel ?? 'Adicionar'))
      ]));
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Text(label)),
        const SizedBox(width: 12),
        Expanded(child: Text(value, textAlign: TextAlign.end))
      ]));
}

class _ClinicalText extends StatelessWidget {
  const _ClinicalText({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Align(
      alignment: Alignment.centerLeft,
      child: Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 4),
            Text(value)
          ])));
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({required this.text});
  final String text;
  @override
  Widget build(BuildContext context) => Card(
      child: Padding(
          padding: const EdgeInsets.all(18),
          child: Row(children: [
            const Icon(Icons.info_outline),
            const SizedBox(width: 12),
            Expanded(child: Text(text))
          ])));
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({required this.message});
  final String message;
  @override
  Widget build(BuildContext context) => Card(
      child: Padding(
          padding: const EdgeInsets.all(18),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(Icons.error_outline,
                color: Theme.of(context).colorScheme.error),
            const SizedBox(width: 12),
            Expanded(child: Text(message))
          ])));
}
