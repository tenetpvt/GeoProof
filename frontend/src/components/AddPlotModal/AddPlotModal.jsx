
import React, { useState, useRef } from 'react';
import api from '../../api/axios';
import './AddPlotModal.css';

const AddPlotModal = ({ isOpen, onClose, onSave }) => {
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        plot_id: '',
        allottee_name: '',
        industry_name: '',
        industry_type: '',
        sector: '',
        allotted_area_sqm: '',
        used_area_sqm: '',
        utilization_percentage: '',
        allotment_date: '',
        lease_paid: false,
        water_charges_paid: false,
        other_dues_clear: false,
        status: 'Compliant'
    });
    const fileInputRef = useRef(null);

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            setFile(selectedFile);
            setPreview(URL.createObjectURL(selectedFile));
            // Auto-trigger extraction
            handleExtraction(selectedFile);
        }
    };

    const handleExtraction = async (selectedFile) => {
        setLoading(true);
        const formData = new FormData();
        formData.append('file', selectedFile);

        try {
            const response = await api.post('/ai/extract-deed', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            const extracted = JSON.parse(response.data.extracted_data);

            // Calculate utilization
            let utilization = '';
            if (extracted.allotted_area_sqm && extracted.used_area_sqm) {
                utilization = ((extracted.used_area_sqm / extracted.allotted_area_sqm) * 100).toFixed(1);
            }

            setFormData(prev => ({
                ...prev,
                plot_id: extracted.plot_no || '',
                allottee_name: extracted.allottee_name || '',
                industry_name: extracted.industry_name || '',
                industry_type: extracted.industry_type || '',
                sector: extracted.sector || '',
                allotted_area_sqm: extracted.allotted_area_sqm || '',
                used_area_sqm: extracted.used_area_sqm || '',
                utilization_percentage: utilization,
                allotment_date: extracted.allotment_date || '',
                lease_paid: extracted.lease_paid || false,
                water_charges_paid: extracted.water_charges_paid || false,
                other_dues_clear: extracted.other_dues_clear || false
            }));
        } catch (error) {
            console.error("Extraction failed:", error);
            alert("Failed to extract data. Please fill manually.");
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => {
            const updates = { [name]: type === 'checkbox' ? checked : value };

            // Auto-calculate utilization
            if (name === 'allotted_area_sqm' || name === 'used_area_sqm') {
                const allotted = name === 'allotted_area_sqm' ? parseFloat(value) : parseFloat(prev.allotted_area_sqm);
                const used = name === 'used_area_sqm' ? parseFloat(value) : parseFloat(prev.used_area_sqm);
                if (allotted && used) {
                    updates.utilization_percentage = ((used / allotted) * 100).toFixed(1);
                }
            }
            return { ...prev, ...updates };
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(formData);
        onClose();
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
                    {/* Large Dashed Box Upload - Reference Style */}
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

                    {/* Grid Form - Reference Style */}
                    <form onSubmit={handleSubmit} className="plot-form-reference">

                        {/* Row 1 */}
                        <div className="form-group">
                            <label>Plot ID</label>
                            <input name="plot_id" value={formData.plot_id} onChange={handleChange} placeholder="e.g. SIL-D-099" />
                        </div>
                        <div className="form-group">
                            <label>Allotment Date</label>
                            <input name="allotment_date" type="date" value={formData.allotment_date} onChange={handleChange} />
                        </div>

                        {/* Row 2 (Full Width) */}
                        <div className="form-group full-width">
                            <label>Allottee Name</label>
                            <input name="allottee_name" value={formData.allottee_name} onChange={handleChange} />
                        </div>

                        {/* Row 3 */}
                        <div className="form-group">
                            <label>Industry Name</label>
                            <input name="industry_name" value={formData.industry_name} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>Industry Type</label>
                            <input name="industry_type" value={formData.industry_type} onChange={handleChange} placeholder="e.g. Steel" />
                        </div>
                        <div className="form-group">
                            <label>Sector</label>
                            <input name="sector" value={formData.sector} onChange={handleChange} />
                        </div>

                        {/* Row 4 */}
                        <div className="form-group">
                            <label>Allotted Area (sqm)</label>
                            <input name="allotted_area_sqm" type="number" value={formData.allotted_area_sqm} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>Used Area (sqm)</label>
                            <input name="used_area_sqm" type="number" value={formData.used_area_sqm} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>Utilization (%)</label>
                            <input name="utilization_percentage" value={formData.utilization_percentage} readOnly className="readonly-input" />
                        </div>

                        {/* Checkboxes - Row Layout */}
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
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleSubmit}>Save Plot</button>
                </div>
            </div>
        </div>
    );
};

export default AddPlotModal;
