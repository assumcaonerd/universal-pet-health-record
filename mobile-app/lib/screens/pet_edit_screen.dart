import 'package:flutter/material.dart';
import '../core/api_client.dart';
import '../core/offline_store.dart';
import '../models/pet.dart';
import '../services/offline_sync_service.dart';

class PetEditScreen extends StatefulWidget {
  const PetEditScreen({super.key, required this.api, required this.pet});
  final ApiClient api;
  final Pet pet;

  @override
  State<PetEditScreen> createState() => _PetEditScreenState();
}

class _PetEditScreenState extends State<PetEditScreen> {
  late final TextEditingController _name;
  late final TextEditingController _breed;
  late final TextEditingController _microchip;
  late String _species;
  DateTime? _birthDate;
  late final _sex = TextEditingController(text: widget.pet.sex);
  late final _coat = TextEditingController(text: widget.pet.coat);
  late final _chronicConditions =
      TextEditingController(text: widget.pet.chronicConditions);
  @override
  void dispose() {
    for (final c in [
      _name,
      _breed,
      _microchip,
      _sex,
      _coat,
      _chronicConditions
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: widget.pet.name);
    _breed = TextEditingController(text: widget.pet.breed ?? '');
    _microchip = TextEditingController(text: widget.pet.microchip ?? '');
    _species = widget.pet.species;
    _birthDate = widget.pet.birthDate;
  }

  Map<String, dynamic> _payload() => {
        'name': _name.text.trim(),
        'species': _species,
        'sex': _sex.text.trim(),
        'coat': _coat.text.trim(),
        'chronicConditions': _chronicConditions.text.trim(),
        'breed': _breed.text.trim().isEmpty ? null : _breed.text.trim(),
        'microchip':
            _microchip.text.trim().isEmpty ? null : _microchip.text.trim(),
        'birthDate': _birthDate?.toIso8601String(),
      };

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) return;
    if (_saving) return;
    if (_microchip.text.trim().isNotEmpty &&
        !RegExp(r'^[0-9]{15}$').hasMatch(_microchip.text.trim())) {
      setState(() => _error = 'O microchip deve ter 15 dígitos.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final payload = _payload();
    try {
      await widget.api.patch('/pets/${widget.pet.id}', payload);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      if (!e.transient) {
        if (mounted) setState(() => _error = e.message);
        return;
      }
      await OfflineSyncService(widget.api, OfflineStore())
          .queuePetUpdate(widget.pet, payload);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text(
              'Sem conexão. Alteração salva com segurança e aguardando sincronização.')));
      Navigator.of(context).pop(true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Editar pet')),
        body: ListView(padding: const EdgeInsets.all(20), children: [
          TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Nome')),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
              initialValue: _species,
              decoration: const InputDecoration(labelText: 'Espécie'),
              items: const [
                DropdownMenuItem(value: 'DOG', child: Text('Cachorro')),
                DropdownMenuItem(value: 'CAT', child: Text('Gato')),
                DropdownMenuItem(value: 'BIRD', child: Text('Ave')),
                DropdownMenuItem(value: 'RABBIT', child: Text('Coelho')),
                DropdownMenuItem(value: 'OTHER', child: Text('Outro')),
              ],
              onChanged: (value) =>
                  setState(() => _species = value ?? _species)),
          const SizedBox(height: 16),
          TextField(
              controller: _breed,
              decoration: const InputDecoration(labelText: 'Raça')),
          const SizedBox(height: 16),
          TextField(
              controller: _sex,
              decoration: const InputDecoration(labelText: 'Sexo')),
          const SizedBox(height: 16),
          TextField(
              controller: _coat,
              decoration: const InputDecoration(labelText: 'Pelagem')),
          const SizedBox(height: 16),
          TextField(
              controller: _chronicConditions,
              decoration: const InputDecoration(
                  labelText: 'Condições crônicas informadas pelo responsável')),
          const SizedBox(height: 16),
          TextField(
              controller: _microchip,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Microchip')),
          const SizedBox(height: 16),
          ListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Nascimento'),
              subtitle: Text(_birthDate == null
                  ? 'Não informado'
                  : '${_birthDate!.day.toString().padLeft(2, '0')}/${_birthDate!.month.toString().padLeft(2, '0')}/${_birthDate!.year}'),
              trailing: const Icon(Icons.calendar_month),
              onTap: () async {
                final picked = await showDatePicker(
                    context: context,
                    firstDate: DateTime(1980),
                    lastDate: DateTime.now(),
                    initialDate: _birthDate ??
                        DateTime.now().subtract(const Duration(days: 365)));
                if (picked != null) setState(() => _birthDate = picked);
              }),
          if (_error != null)
            Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_error!,
                    style:
                        TextStyle(color: Theme.of(context).colorScheme.error))),
          const SizedBox(height: 24),
          FilledButton(
              onPressed: _saving ? null : _save,
              child: Text(_saving ? 'Salvando...' : 'Salvar alterações')),
        ]),
      );
}
