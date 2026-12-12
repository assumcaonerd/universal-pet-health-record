import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:uuid/uuid.dart';
import '../core/api_client.dart';
import '../core/offline_store.dart';
import '../models/clinical_models.dart';
import '../services/professional_access.dart';

const _dates = {
  'occurredAt': 'Atendimento',
  'followUpAt': 'Retorno',
  'dateAdministered': 'Aplicação',
  'nextDueDate': 'Próxima dose',
  'startsAt': 'Início',
  'endsAt': 'Término'
};
const _numbers = {
  'temperatureC',
  'weightKg',
  'heartRateBpm',
  'respiratoryRatePerMin',
  'intervalMinutes'
};
const _required = {
  'type',
  'reason',
  'vaccineName',
  'medication',
  'dosage',
  'frequency'
};

String? validateClinicalField(String key, String? text) {
  final s = text?.trim() ?? '';
  if (s.isEmpty) return _required.contains(key) ? 'Campo obrigatório' : null;
  if (!_numbers.contains(key)) return null;
  final n = num.tryParse(s.replaceAll(',', '.'));
  if (n == null || !n.isFinite) return 'Número inválido';
  if (key == 'weightKg' && n <= 0) return 'Informe um peso positivo';
  if (key == 'intervalMinutes' && (n is! int || n < 15 || n > 43200)) {
    return 'Informe de 15 a 43.200 minutos';
  }
  if ((key == 'heartRateBpm' || key == 'respiratoryRatePerMin') &&
      (n is! int || n < 0 || n > 2147483647)) {
    return 'Informe um número inteiro não negativo';
  }
  return null;
}

String? validateClinicalDates(String kind, Data data) {
  final keys = switch (kind) {
    'medical-records' => ('occurredAt', 'followUpAt'),
    'vaccinations' => ('dateAdministered', 'nextDueDate'),
    _ => ('startsAt', 'endsAt')
  };
  final start = DateTime.tryParse(data[keys.$1]?.toString() ?? '');
  final end = DateTime.tryParse(data[keys.$2]?.toString() ?? '');
  if (start == null &&
      (kind != 'prescriptions' ||
          data['intervalMinutes'] != null ||
          end != null)) {
    return 'Informe data e hora de ${_dates[keys.$1]!.toLowerCase()}.';
  }
  if (start != null && end != null && !end.isAfter(start)) {
    return 'A segunda data deve ser posterior à primeira.';
  }
  if (kind != 'prescriptions' &&
      start != null &&
      start.isAfter(DateTime.now())) {
    return 'A data do registro não pode estar no futuro.';
  }
  return null;
}

class ClinicalForm extends StatefulWidget {
  const ClinicalForm(
      {super.key,
      required this.access,
      required this.title,
      required this.kind,
      this.amend});
  final ProfessionalAccess access;
  final String title, kind;
  final MedicalRecord? amend;
  @override
  State<ClinicalForm> createState() => _ClinicalFormState();
}

class _ClinicalFormState extends State<ClinicalForm> {
  final _form = GlobalKey<FormState>();
  final _store = OfflineStore();
  final _controllers = <String, TextEditingController>{};
  final _data = <String, dynamic>{};
  bool _busy = false, _dirty = false, _loading = true, _closed = false;
  String? _error;
  String _id = const Uuid().v4();
  ProfessionalAccess get access => widget.access;
  String get _key =>
      widget.amend == null ? widget.kind : 'amend_${widget.amend!.id}';
  late final Map<String, String> _labels = switch (widget.kind) {
    'medical-records' => {
        if (widget.amend == null) 'type': 'Tipo de atendimento',
        ...examLabels,
        if (widget.amend != null) 'reason': 'Justificativa da retificação'
      },
    'vaccinations' => {
        'vaccineName': 'Nome da vacina',
        'manufacturer': 'Fabricante',
        'batchNumber': 'Número do lote'
      },
    _ => {
        'medication': 'Medicamento',
        'dosage': 'Dosagem',
        'administrationRoute': 'Via de administração',
        'frequency': 'Frequência',
        'duration': 'Duração',
        'instructions': 'Instruções',
        'intervalMinutes': 'Intervalo em minutos'
      }
  };
  late final List<String> _dateKeys = widget.amend != null
      ? []
      : switch (widget.kind) {
          'medical-records' => ['occurredAt', 'followUpAt'],
          'vaccinations' => ['dateAdministered', 'nextDueDate'],
          _ => ['startsAt', 'endsAt']
        };
  @override
  void initState() {
    super.initState();
    access.ended.addListener(_lock);
    if (access.ended.value) {
      _lock();
    } else {
      _restore();
    }
  }

  void _lock() {
    if (!mounted || _closed) return;
    final save = _dirty && !_busy && !_loading && _store.active;
    setState(() {
      _loading = false;
      _closed = true;
      _dirty = false;
      _error = 'Acesso encerrado. Solicite outra autorização.';
    });
    if (save) unawaited(_keepOnLock());
  }

  Future<void> _keepOnLock() async {
    try {
      await _persist();
      if (mounted) {
        setState(() => _error =
            'Acesso encerrado. Rascunho protegido. Solicite outra autorização.');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error =
            'Acesso encerrado. Não foi possível salvar as últimas alterações.');
      }
    }
  }

  Future<void> _restore() async {
    try {
      await access.check();
      final draft = await _store.draft(access.pet.id, _key);
      if (!mounted || _closed) return;
      _data.addAll(widget.amend?.values ?? {});
      if (draft != null) {
        if (widget.amend != null &&
            draft['expectedVersion'] != widget.amend!.currentVersion) {
          setState(() {
            _closed = true;
            _loading = false;
            _error =
                'O registro mudou desde o rascunho. O rascunho foi preservado. Confira o histórico antes de retificar.';
          });
          return;
        }
        _id = draft['clientEventId'] as String;
        _data.addAll(draft['fields'] as Data);
        _dirty = true;
      }
      for (final key in _labels.keys) {
        _controllers[key] =
            TextEditingController(text: _data.remove(key)?.toString() ?? '');
      }
      setState(() => _loading = false);
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _closed = true;
          _error =
              'Não foi possível validar o acesso. Abra o prontuário com autorização válida.';
        });
      }
    }
  }

  @override
  void dispose() {
    access.ended.removeListener(_lock);
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Data get _raw =>
      {..._data, for (final e in _controllers.entries) e.key: e.value.text};
  Future<void> _persist() => _store.putDraft(access.pet.id, _key, {
        'clientEventId': _id,
        'fields': _raw,
        if (widget.amend != null)
          'expectedVersion': widget.amend!.currentVersion
      });
  Future<void> _draft() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await _persist();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text(
                'Rascunho protegido salvo neste aparelho. Ainda não enviado.')));
        Navigator.pop(context, false);
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error =
              'Não foi possível proteger o rascunho. Os campos continuam preenchidos.';
          _busy = false;
        });
      }
    }
  }

  Future<void> _pick(String k) async {
    final previous = DateTime.tryParse(_data[k]?.toString() ?? '')?.toLocal() ??
        DateTime.now();
    final d = await showDatePicker(
        context: context,
        firstDate: DateTime(1900),
        lastDate: DateTime(2200),
        initialDate: previous);
    if (!mounted || d == null) return;
    final t = await showTimePicker(
        context: context, initialTime: TimeOfDay.fromDateTime(previous));
    if (!mounted || t == null) return;
    setState(() {
      _dirty = true;
      _data[k] = DateTime(d.year, d.month, d.day, t.hour, t.minute)
          .toUtc()
          .toIso8601String();
    });
  }

  Future<void> _save() async {
    if (_busy || !_form.currentState!.validate()) return;
    final payload = <String, dynamic>{..._data, 'clientEventId': _id};
    for (final e in _controllers.entries) {
      final v = e.value.text.trim();
      if (v.isEmpty) {
        if (widget.amend?.values[e.key] != null) payload[e.key] = null;
        continue;
      }
      payload[e.key] =
          _numbers.contains(e.key) ? num.parse(v.replaceAll(',', '.')) : v;
    }
    final amendment = widget.amend;
    if (amendment == null) {
      final error = validateClinicalDates(widget.kind, payload);
      if (error != null) {
        setState(() => _error = error);
        return;
      }
    } else {
      payload['expectedVersion'] = amendment.currentVersion;
      if (!examLabels.keys.any((k) => payload[k] != amendment.values[k])) {
        setState(() => _error = 'Altere um campo para retificar o registro.');
        return;
      }
    }
    if (payload['organizationId'] != null &&
        !access.organizations
            .any((o) => o['id'] == payload['organizationId'])) {
      setState(() => _error = 'Escolha uma organização com vínculo vigente.');
      return;
    }
    if (payload['medicalRecordId'] != null &&
        !access.records.any((r) => r.id == payload['medicalRecordId'])) {
      setState(() => _error = 'Confira o atendimento relacionado.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _persist();
      final created = await access.save(widget.kind, payload, amend: amendment);
      _dirty = false;
      try {
        await _store.discard(access.pet.id, _key);
      } catch (_) {/* Same operation key is safe on retry. */}
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(created
              ? 'Registro confirmado pelo servidor.'
              : 'Registro já confirmado. Nenhuma duplicação.')));
      Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (e.statusCode == 403) _lock();
      if (mounted) {
        setState(() => _error = e.statusCode == 403
            ? 'Autorização indisponível. Rascunho protegido. Solicite novo QR para reenviar.'
            : '${e.message} Rascunho preservado. Confira o histórico antes de reenviar.');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error =
            'Não foi possível confirmar a operação. Confira o histórico.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _leave() async {
    if (_busy) return;
    final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
                title: const Text('Descartar as alterações?'),
                content: const Text(
                    'O rascunho deste formulário também será apagado.'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx, false),
                      child: const Text('Voltar')),
                  TextButton(
                      onPressed: () => Navigator.pop(ctx, true),
                      child: const Text('Descartar'))
                ]));
    if (confirmed == true && mounted) {
      await _store.discard(access.pet.id, _key);
      if (mounted) Navigator.pop(context, false);
    }
  }

  int _limit(String k) => switch (k) {
        'type' => 80,
        'vaccineName' || 'manufacturer' => 160,
        'batchNumber' || 'administrationRoute' => 120,
        'reason' => 500,
        'instructions' || 'chiefComplaint' => 2000,
        'notes' || 'physicalExam' || 'anamnesis' => 8000,
        'suspectedDiagnosis' ||
        'diagnosis' ||
        'treatment' ||
        'clinicalPlan' =>
          4000,
        _ => 200
      };
  Widget _relation(String field, String label, Map<String, String> options) =>
      DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: options.containsKey(_data[field])
              ? _data[field] as String?
              : null,
          decoration: InputDecoration(labelText: label),
          items: [
            const DropdownMenuItem(value: '', child: Text('Sem vínculo')),
            for (final e in options.entries)
              DropdownMenuItem(
                  value: e.key,
                  child: Text(e.value, overflow: TextOverflow.ellipsis))
          ],
          onChanged: (v) => setState(() {
                _dirty = true;
                if (v == null || v.isEmpty) {
                  _data.remove(field);
                } else {
                  _data[field] = v;
                }
              }));
  @override
  Widget build(BuildContext context) => PopScope<bool>(
      canPop: !_dirty && !_busy,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) _leave();
      },
      child: Scaffold(
          appBar: AppBar(title: Text(widget.title)),
          body: SafeArea(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _closed
                      ? Center(child: Text(_error!))
                      : AbsorbPointer(
                          absorbing: _busy,
                          child: Form(
                              key: _form,
                              child: ListView(
                                  padding: const EdgeInsets.all(18),
                                  children: [
                                    Text(access.pet.name,
                                        style: Theme.of(context)
                                            .textTheme
                                            .headlineSmall),
                                    Text(
                                        'Profissional responsável • ${access.api.sessionStore.name}'),
                                    if (_dirty)
                                      const Text(
                                          'Rascunho sem confirmação do servidor',
                                          style: TextStyle(
                                              fontWeight: FontWeight.w600)),
                                    const SizedBox(height: 18),
                                    if (widget.amend == null &&
                                        access.organizations.isNotEmpty) ...[
                                      _relation(
                                          'organizationId', 'Organização', {
                                        for (final org in access.organizations)
                                          org['id'] as String:
                                              org['name'] as String
                                      }),
                                      const SizedBox(height: 14)
                                    ],
                                    if (widget.kind == 'prescriptions' &&
                                        access.records.isNotEmpty) ...[
                                      _relation('medicalRecordId',
                                          'Atendimento relacionado', {
                                        for (final r in access.records)
                                          r.id:
                                              '${r.type} • ${DateFormat('dd/MM/yyyy HH:mm').format(r.occurredAt.toLocal())}'
                                      }),
                                      const SizedBox(height: 14)
                                    ],
                                    for (final k in _dateKeys)
                                      ListTile(
                                          contentPadding: EdgeInsets.zero,
                                          leading: const Icon(Icons.event),
                                          title: Text(_dates[k]!),
                                          subtitle: Text(_data[k] == null
                                              ? 'Escolher data e hora'
                                              : DateFormat('dd/MM/yyyy HH:mm')
                                                  .format(DateTime.parse(
                                                          _data[k] as String)
                                                      .toLocal())),
                                          onTap: () => _pick(k),
                                          trailing: _data[k] == null
                                              ? null
                                              : IconButton(
                                                  tooltip: 'Remover data',
                                                  icon: const Icon(Icons.clear),
                                                  onPressed: () => setState(() {
                                                        _data.remove(k);
                                                        _dirty = true;
                                                      }))),
                                    for (final e in _labels.entries)
                                      Padding(
                                          padding:
                                              const EdgeInsets.only(top: 14),
                                          child: TextFormField(
                                              controller: _controllers[e.key],
                                              maxLength: _limit(e.key),
                                              maxLines:
                                                  _limit(e.key) >= 500 ? 4 : 1,
                                              keyboardType: _numbers
                                                      .contains(e.key)
                                                  ? const TextInputType
                                                      .numberWithOptions(
                                                      decimal: true,
                                                      signed: true)
                                                  : null,
                                              decoration: InputDecoration(
                                                  labelText:
                                                      '${e.value}${_required.contains(e.key) ? " *" : ""}',
                                                  counterText: '',
                                                  alignLabelWithHint: true),
                                              onChanged: (_) {
                                                if (!_dirty) {
                                                  setState(() => _dirty = true);
                                                }
                                              },
                                              validator: (v) =>
                                                  validateClinicalField(
                                                      e.key, v))),
                                    if (widget.kind == 'prescriptions')
                                      const Text(
                                          'Para agendar doses, informe início, término e intervalo.'),
                                    if (_error != null)
                                      Text(_error!,
                                          style: TextStyle(
                                              color: Theme.of(context)
                                                  .colorScheme
                                                  .error)),
                                    const SizedBox(height: 18),
                                    if (_busy) const LinearProgressIndicator(),
                                    FilledButton(
                                        onPressed: _save,
                                        child:
                                            const Text('Confirmar registro')),
                                    OutlinedButton(
                                        onPressed: _draft,
                                        child: const Text(
                                            'Salvar rascunho protegido'))
                                  ]))))));
}
