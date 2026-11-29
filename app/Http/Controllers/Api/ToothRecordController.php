<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreToothRecordRequest;
use App\Http\Requests\UpdateToothRecordRequest;
use App\Models\ToothRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ToothRecordController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = ToothRecord::with(['patient', 'doctor'])
            ->orderBy('patient_reg_number')
            ->orderBy('tooth_number');

        if ($search = $request->query('search')) {
            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('patient_reg_number', 'like', "%{$search}%")
                    ->orWhere('status', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);

        return response()->json($query->paginate($perPage));
    }

    public function store(StoreToothRecordRequest $request): JsonResponse
    {
        $toothRecord = ToothRecord::create($request->validated());

        return response()->json([
            'message' => 'Tooth record created.',
            'tooth_record' => $toothRecord->load(['patient', 'doctor']),
        ], 201);
    }

    public function show(ToothRecord $toothRecord): JsonResponse
    {
        return response()->json($toothRecord->load(['patient', 'doctor']));
    }

    public function update(UpdateToothRecordRequest $request, ToothRecord $toothRecord): JsonResponse
    {
        $toothRecord->update($request->validated());

        return response()->json([
            'message' => 'Tooth record updated.',
            'tooth_record' => $toothRecord->load(['patient', 'doctor']),
        ]);
    }

    public function destroy(ToothRecord $toothRecord): JsonResponse
    {
        $toothRecord->delete();

        return response()->json(['message' => 'Tooth record deleted.']);
    }
}
