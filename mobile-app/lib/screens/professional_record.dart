part of 'pet_detail_screen.dart';

class ProfessionalRecordScreen extends StatefulWidget {
  const ProfessionalRecordScreen({super.key, required this.access});
  final ProfessionalAccess access;
  @override
  State<ProfessionalRecordScreen> createState() => _ProfessionalState();
}

class _ProfessionalState extends State<ProfessionalRecordScreen>
    with WidgetsBindingObserver {
  ProfessionalAccess get a => widget.access;
  Timer? _timer, _expiry;
  bool _blocked = false, _checking = false, _ended = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _expiry = Timer(a.expiresAt.difference(DateTime.now()), _end);
    _timer = Timer.periodic(const Duration(seconds: 25), (_) => _validate());
  }

  @override
  void dispose() {
    _expiry?.cancel();
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _validate();
    } else if (mounted) {
      setState(() => _blocked = true);
    }
  }

  void _end() {
    if (!mounted) return;
    _timer?.cancel();
    a.ended.value = true;
    setState(() {
      _ended = true;
      _blocked = true;
    });
  }

  Future<void> _validate() async {
    if (_checking || _ended || !mounted) return;
    _checking = true;
    try {
      await a.check();
      if (mounted && !_ended) setState(() => _blocked = false);
    } on ApiException catch (e) {
      if (e.statusCode == 403 || e.statusCode == 401) {
        _end();
      } else if (mounted) {
        setState(() => _blocked = true);
      }
    } catch (_) {
      if (mounted) setState(() => _blocked = true);
    } finally {
      _checking = false;
    }
  }

  Future<void> _form(Widget page) async {
    if (_blocked || !a.canWrite) return;
    final saved = await Navigator.push<bool>(
        context, MaterialPageRoute(builder: (_) => page));
    if (!mounted) return;
    if (saved == true && a.remaining <= 0) {
      _end();
      return;
    }
    await _validate();
  }

  Future<void> _download(String id) async {
    try {
      await a.download(id);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Exame indisponível ou limite atingido.')));
      }
    }
  }

  String _date(dynamic value) => DateFormat('dd/MM/yyyy HH:mm')
      .format(DateTime.parse(value as String).toLocal());
  @override
  Widget build(BuildContext context) {
    if (_blocked || _ended) {
      return Scaffold(
          appBar: AppBar(title: const Text('Acesso profissional')),
          body: Center(
              child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Text(_ended
                        ? 'Acesso encerrado. Para uma nova consulta, solicite outra autorização.'
                        : 'Acesso suspenso até a confirmação pelo servidor.'),
                    if (!_ended)
                      OutlinedButton(
                          onPressed: _validate,
                          child: const Text('Verificar novamente')),
                    FilledButton(
                        onPressed: () => Navigator.pop(context),
                        child: const Text('Fechar'))
                  ]))));
    }
    final pet = a.pet;
    final allergies = a.rows('allergies').where((r) => r['active'] == true);
    return Scaffold(
        appBar: AppBar(title: Text(pet.name)),
        body: SafeArea(
            child: ListView(padding: const EdgeInsets.all(18), children: [
          Text([pet.speciesName, pet.breed, pet.sex, pet.coat, pet.microchip]
              .whereType<String>()
              .join(' • ')),
          if (pet.chronicConditions?.isNotEmpty == true)
            Text(
                'Condições informadas pelo responsável: ${pet.chronicConditions}'),
          Card(
              child: ListTile(
                  leading: const Icon(Icons.verified_user_outlined),
                  title: Text(a.canWrite
                      ? 'Registro autorizado • ${a.remaining} restante(s)'
                      : 'Somente leitura'),
                  subtitle: Text(
                      'Até ${DateFormat('dd/MM/yyyy HH:mm').format(a.expiresAt.toLocal())}'))),
          if (allergies.isEmpty)
            const Text('Nenhuma alergia ativa registrada.'),
          for (final r in allergies)
            Card(
                color: Theme.of(context).colorScheme.errorContainer,
                child: ListTile(
                    leading: const Icon(Icons.warning_amber),
                    title: Text('Alergia: ${r["allergen"]}'),
                    subtitle: Text([
                      severityLabel(r['severity'] as String),
                      if (r['reaction'] != null) r['reaction']
                    ].join(' • ')))),
          if (a.canWrite) ...[
            FilledButton.icon(
                onPressed: () => _form(MedicalRecordFormScreen(access: a)),
                icon: const Icon(Icons.add),
                label: const Text('Novo atendimento')),
            OutlinedButton.icon(
                onPressed: () => _form(VaccinationFormScreen(access: a)),
                icon: const Icon(Icons.vaccines_outlined),
                label: const Text('Nova vacinação')),
            OutlinedButton.icon(
                onPressed: () => _form(PrescriptionFormScreen(access: a)),
                icon: const Icon(Icons.medication_outlined),
                label: const Text('Nova prescrição')),
          ],
          const _SectionHeader(title: 'Histórico clínico', icon: Icons.history),
          if (a.records.isEmpty) const _EmptyCard(text: 'Nenhum atendimento.'),
          for (final r in a.records)
            ExpansionTile(
                title: Text(r.type),
                subtitle: Text(
                    '${DateFormat('dd/MM/yyyy HH:mm').format(r.occurredAt.toLocal())} • ${r.professional ?? ""} • v${r.currentVersion}'),
                children: [
                  for (final field in r.values.entries)
                    _ClinicalText(
                        label: examLabels[field.key]!,
                        value: field.value.toString()),
                  if (r.followUpAt != null)
                    Text(
                        'Retorno em ${DateFormat('dd/MM/yyyy HH:mm').format(r.followUpAt!.toLocal())}'),
                  if (a.canWrite &&
                      r.veterinarianId == a.api.sessionStore.userId)
                    TextButton(
                        onPressed: () => _form(
                            MedicalRecordFormScreen(access: a, record: r)),
                        child: const Text('Retificar atendimento')),
                  for (final v in r.versions.reversed)
                    ExpansionTile(
                        title: Text('Versão ${v.version} • ${v.reason ?? ""}'),
                        children: [
                          for (final e in v.values.entries)
                            _ClinicalText(
                                label: examLabels[e.key]!,
                                value: e.value.toString())
                        ])
                ]),
          const _SectionHeader(
              title: 'Vacinação', icon: Icons.vaccines_outlined),
          if (a.rows('vaccinations').isEmpty)
            const _EmptyCard(text: 'Nenhuma vacina.'),
          for (final row in a.rows('vaccinations'))
            ListTile(
                title: Text(row['vaccineName'] as String),
                subtitle: Text([
                  _date(row['dateAdministered']),
                  row['manufacturer'],
                  row['batchNumber'],
                  if (row['nextDueDate'] != null)
                    'Próxima: ${_date(row["nextDueDate"])}',
                  row['veterinarian']?['name']
                ].whereType<String>().join(' • '))),
          const _SectionHeader(
              title: 'Prescrições', icon: Icons.medication_outlined),
          if (a.rows('prescriptions').isEmpty)
            const _EmptyCard(text: 'Nenhuma prescrição.'),
          for (final r in a.rows('prescriptions'))
            ListTile(
                title: Text(r['medication'] as String),
                subtitle: Text([
                  r['dosage'],
                  r['administrationRoute'],
                  r['frequency'],
                  r['duration'],
                  r['instructions'],
                  if (r['startsAt'] != null) _date(r['startsAt']),
                  if (r['endsAt'] != null) _date(r['endsAt']),
                  if (r['intervalMinutes'] != null)
                    '${r["intervalMinutes"]} min',
                  r['veterinarian']?['name']
                ].whereType<String>().join(' • '))),
          const _SectionHeader(
              title: 'Exames e anexos', icon: Icons.folder_open),
          if (a.rows('attachments').isEmpty)
            const _EmptyCard(text: 'Nenhum documento.'),
          for (final doc in a.rows('attachments'))
            ListTile(
                title: Text(doc['fileName'] as String),
                trailing: const Icon(Icons.open_in_new),
                onTap: () => _download(doc['id'] as String))
        ])));
  }
}
