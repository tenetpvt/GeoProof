import React, { useState, useRef } from 'react';
import api from '../../api/axios';
import './AddPlotModal.css';

const INITIAL_FORM = {
    plot_id: '',
    allottee_name: '',
    industry_name: '',
    industry_type: 'INDUSTRIAL PURPOSE',
    industrial_area: 'Siltara',
    sector: 'Sector-A',
    allotted_area_sqm: '',
    used_area_sqm: '',
    utilization_percentage: '',
    allotment_date: new Date().toISOString().split('T')[0],
    center_lat: '21.2514',
    center_lng: '81.6296',
    lease_paid: true,
    water_charges_paid: true,
    other_dues_clear: true,
    status: 'compliant'
};

const AddPlotModal = ({ isOpen, onClose, onSave }) => {
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [formData, setFormData] = useState(INITIAL_FORM);
    const fileInputRef = useRef(null);

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            setFile(selectedFile);
            setPreview(selectedFile.type.startsWith('image/') ? URL.createObjectURL(selectedFile) : null);
            handleExtraction(selectedFile);
        }
    };

    const handleExtraction = async (selectedFile) => {
        setLoading(true);
        setError('');
        const uploadData = new FormData();
        uploadData.append('file', selectedFile);

        try {
            const response = await api.post('/ai/extract-deed', uploadData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            let extracted = response.data.extracted_data;
            if (typeof extracted === 'string') {
                const cleaned = extracted.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
                extracted = JSON.parse(cleaned);
            }

            if (!extracted || extracted.error) {
                throw new Error(extracted?.error || 'Could not parse extracted deed fields');
            }

            let utilization = '';
            if (extracted.allotted_area_sqm && extracted.used_area_sqm) {
                utilization = ((extracted.used_area_sqm / extracted.allotted_area_sqm) * 100).toFixed(1);
            }

            setFormData(prev => ({
                ...prev,
                plot_id: extracted.plot_no || prev.plot_id,
                allottee_name: extracted.allottee_name || prev.allottee_name,
                industry_name: extracted.industry_name || prev.industry_name,
                industry_type: extracted.industry_type || prev.industry_type,
                sector: extracted.sector || prev.sector,
                allotted_area_sqm: extracted.allotted_area_sqm ?? prev.allotted_area_sqm,
                used_area_sqm: extracted.used_area_sqm ?? prev.used_area_sqm,
                utilization_percentage: utilization || prev.utilization_percentage,
                allotment_date: extracted.allotment_date || prev.allotment_date,
                lease_paid: extracted.lease_paid ?? prev.lease_paid,
                water_charges_paid: extracted.water_charges_paid ?? prev.water_charges_paid,
                other_dues_clear: extracted.other_dues_clear ?? prev.other_dues_clear
            }));
        } catch (err) {
            console.error('Extraction failed:', err);
            setError('Could not auto-extract deed data. Please fill fields manually.');
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => {
            const updates = { [name]: type === 'checkbox' ? checked : value };

            if (name === 'allotted_area_sqm' || name === 'used_area_sqm') {
                const allotted = name === 'allotted_area_sqm' ? parseFloat(value) : parseFloat(prev.allotted_area_sqm);
                const used = name === 'used_area_sqm' ? parseFloat(value) : parseFloat(prev.used_area_sqm);
                if (allotted > 0 && !Number.isNaN(used)) {
                    updates.utilization_percentage = ((used / allotted) * 100).toFixed(1);
                }
            }
            return { ...prev, ...updates };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!formData.plot_id.trim() || !formData.industry_name.trim() || !formData.allotted_area_sqm) {
            setError('Plot ID, Industry Name, and Allotted Area are required.');
            return;
        }

        const lat = parseFloat(formData.center_lat);
        const lng = parseFloat(formData.center_lng);
        const allotted = parseFloat(formData.allotted_area_sqm);
        const used = formData.used_area_sqm !== '' ? parseFloat(formData.used_area_sqm) : allotted * 0.7;

        if (Number.isNaN(lat) || Number.isNaN(lng) || Number.isNaN(allotted) || allotted <= 0) {
            setError('Please enter valid latitude, longitude, and positive area.');
            return;
        }

        setSaving(true);
        try {
            await onSave({
                plot_id: formData.plot_id.trim(),
                industry_name: formData.industry_name.trim(),
                industry_type: formData.industry_type.trim() || 'INDUSTRIAL PURPOSE',
                industrial_area: formData.industrial_area.trim() || 'CSIDC Industrial Area',
                sector: formData.sector.trim() || 'General',
                center_lat: lat,
                center_lng: lng,
                allotted_area_sqm: allotted,
                actual_used_area_sqm: Number.isNaN(used) ? 0 : used,
                allotment_date: formData.allotment_date ? `${formData.allotment_date}T00:00:00` : null,
                status: formData.status,
                lease_paid: formData.lease_paid,
                water_charges_paid: formData.water_charges_paid,
                other_dues_clear: formData.other_dues_clear
            });
            setFormData(INITIAL_FORM);
            setFile(null);
            setPreview(null);
            onClose();
        } catch (err) {
            setError(err.response?.data?.detail || err.message || 'Failed to save plot.');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay">
            <div className="modal-content add-plot-modal">
                <div className="modal-header">
                    <h2>Add New Plot</h2>
                    <button className="close-btn" onClick={onClose} aria-label="Close">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </div>

                <div className="modal-body">
                    {error && (
                        <div className="notification-message error" style={{ marginBottom: 14, borderRadius: 4, border: '1px solid var(--led-red-border)' }}>
                            {error}
                        </div>
                    )}

                    <div className="upload-section-reference" onClick={() => fileInputRef.current.click()}>
                        <input
                            type="file"
                            ref={fileInputRef}
                            style={{ display: 'none' }}
                            accept="image/*,application/pdf"
                            onChange={handleFileChange}
                        />
                        {preview ? (
                            <div className="preview-container">
                                <img src={preview} alt="Deed Preview" className="deed-preview" />
                                <div className="preview-overlay">
                                    <span>Click to Replace</span>
                                </div>
                            </div>
                        ) : file ? (
                            <div className="upload-content-centered">
                                <div className="upload-title">{file.name}</div>
                                <div className="upload-subtitle">Click to replace document</div>
                            </div>
                        ) : (
                            <div className="upload-content-centered">
                                <div className="icon-file-wrapper">
                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                        <polyline points="14 2 14 8 20 8"></polyline>
                                        <line x1="16" y1="13" x2="8" y2="13"></line>
                                        <line x1="16" y1="17" x2="8" y2="17"></line>
                                        <polyline points="10 9 9 9 8 9"></polyline>
                                    </svg>
                                </div>
                                <div className="upload-text-group">
                                    <span className="upload-title">Click to Upload Lease Deed</span>
                                    <span className="upload-subtitle">Auto-fills form using AI</span>
                                </div>
                            </div>
                        )}
                        {loading && (
                            <div className="extraction-loader">
                                <div className="spinner"></div>
                                <p>Extracting Data...</p>
                            </div>
                        )}
                    </div>

                    <form onSubmit={handleSubmit} className="plot-form-reference">
                        <div className="form-group">
                            <label>Plot ID *</label>
                            <input name="plot_id" value={formData.plot_id} onChange={handleChange} placeholder="e.g. IA-9901" required />
                        </div>
                        <div className="form-group">
                            <label>Industrial Area *</label>
                            <input name="industrial_area" value={formData.industrial_area} onChange={handleChange} placeholder="e.g. Siltara" required />
                        </div>
                        <div className="form-group">
                            <label>Allotment Date</label>
                            <input name="allotment_date" type="date" value={formData.allotment_date} onChange={handleChange} />
                        </div>

                        <div className="form-group">
                            <label>Industry Name *</label>
                            <input name="industry_name" value={formData.industry_name} onChange={handleChange} placeholder="e.g. CG Steel Works" required />
                        </div>
                        <div className="form-group">
                            <label>Industry Type</label>
                            <input name="industry_type" value={formData.industry_type} onChange={handleChange} placeholder="e.g. Steel" />
                        </div>
                        <div className="form-group">
                            <label>Sector</label>
                            <input name="sector" value={formData.sector} onChange={handleChange} />
                        </div>

                        <div className="form-group">
                            <label>Allotted Area (sqm) *</label>
                            <input name="allotted_area_sqm" type="number" min="1" step="0.1" value={formData.allotted_area_sqm} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label>Used Area (sqm)</label>
                            <input name="used_area_sqm" type="number" min="0" step="0.1" value={formData.used_area_sqm} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>Utilization (%)</label>
                            <input name="utilization_percentage" value={formData.utilization_percentage} readOnly className="readonly-input" />
                        </div>

                        <div className="form-group">
                            <label>Center Latitude</label>
                            <input name="center_lat" type="number" step="0.000001" value={formData.center_lat} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label>Center Longitude</label>
                            <input name="center_lng" type="number" step="0.000001" value={formData.center_lng} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label>Compliance Status</label>
                            <select name="status" value={formData.status} onChange={handleChange}>
                                <option value="compliant">Compliant</option>
                                <option value="violation">Violation</option>
                                <option value="underutilized">Underutilized</option>
                            </select>
                        </div>

                        <div className="form-group full-width checkbox-container">
                            <label className="checkbox-pill">
                                <input type="checkbox" name="lease_paid" checked={formData.lease_paid} onChange={handleChange} />
                                <span>Lease Paid</span>
                            </label>
                            <label className="checkbox-pill">
                                <input type="checkbox" name="water_charges_paid" checked={formData.water_charges_paid} onChange={handleChange} />
                                <span>Water Paid</span>
                            </label>
                            <label className="checkbox-pill">
                                <input type="checkbox" name="other_dues_clear" checked={formData.other_dues_clear} onChange={handleChange} />
                                <span>Dues Clear</span>
                            </label>
                        </div>
                    </form>
                </div>

                <div className="modal-footer">
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="btn-primary" onClick={handleSubmit} disabled={saving}>
                        {saving ? 'Saving...' : 'Save Plot'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AddPlotModal;
