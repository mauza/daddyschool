package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"time"
)

// PB is a thin PocketBase admin (superuser) REST client.
type PB struct {
	BaseURL string
	token   string
	http    *http.Client
}

func NewPB(baseURL string) *PB {
	return &PB{BaseURL: baseURL, http: &http.Client{Timeout: 30 * time.Second}}
}

func (p *PB) do(method, path string, body interface{}) (int, []byte, error) {
	var rdr io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return 0, nil, err
		}
		rdr = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, p.BaseURL+path, rdr)
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if p.token != "" {
		req.Header.Set("Authorization", p.token)
	}
	resp, err := p.http.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, data, nil
}

// Authenticate logs in as a superuser and stores the token.
func (p *PB) Authenticate(email, password string) error {
	status, data, err := p.do("POST", "/api/collections/_superusers/auth-with-password", map[string]string{
		"identity": email,
		"password": password,
	})
	if err != nil {
		return err
	}
	if status != 200 {
		return fmt.Errorf("auth failed (%d): %s", status, data)
	}
	var out struct {
		Token string `json:"token"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		return err
	}
	if out.Token == "" {
		return fmt.Errorf("auth returned no token")
	}
	p.token = out.Token
	return nil
}

// ListRecords returns every record in a collection (paginated).
func (p *PB) ListRecords(coll string) ([]map[string]interface{}, error) {
	var all []map[string]interface{}
	page := 1
	for {
		q := url.Values{}
		q.Set("page", strconv.Itoa(page))
		q.Set("perPage", "500")
		q.Set("skipTotal", "true")
		status, data, err := p.do("GET", "/api/collections/"+coll+"/records?"+q.Encode(), nil)
		if err != nil {
			return nil, err
		}
		if status != 200 {
			return nil, fmt.Errorf("list %s failed (%d): %s", coll, status, data)
		}
		var out struct {
			Items []map[string]interface{} `json:"items"`
		}
		if err := json.Unmarshal(data, &out); err != nil {
			return nil, err
		}
		all = append(all, out.Items...)
		if len(out.Items) < 500 {
			break
		}
		page++
	}
	return all, nil
}

func (p *PB) CreateRecord(coll string, payload map[string]interface{}) (string, error) {
	status, data, err := p.do("POST", "/api/collections/"+coll+"/records", payload)
	if err != nil {
		return "", err
	}
	if status != 200 {
		return "", fmt.Errorf("create %s failed (%d): %s", coll, status, data)
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		return "", err
	}
	return out.ID, nil
}

func (p *PB) UpdateRecord(coll, id string, payload map[string]interface{}) error {
	status, data, err := p.do("PATCH", "/api/collections/"+coll+"/records/"+id, payload)
	if err != nil {
		return err
	}
	if status != 200 {
		return fmt.Errorf("update %s/%s failed (%d): %s", coll, id, status, data)
	}
	return nil
}

// multipart builds a multipart/form-data body from scalar fields + uploaded files.
func multipartBody(fields map[string]string, fileField string, filePaths []string) (*bytes.Buffer, string, error) {
	buf := &bytes.Buffer{}
	w := multipart.NewWriter(buf)
	for k, v := range fields {
		if err := w.WriteField(k, v); err != nil {
			return nil, "", err
		}
	}
	for _, path := range filePaths {
		f, err := os.Open(path)
		if err != nil {
			return nil, "", err
		}
		part, err := w.CreateFormFile(fileField, filepath.Base(path))
		if err != nil {
			f.Close()
			return nil, "", err
		}
		if _, err := io.Copy(part, f); err != nil {
			f.Close()
			return nil, "", err
		}
		f.Close()
	}
	if err := w.Close(); err != nil {
		return nil, "", err
	}
	return buf, w.FormDataContentType(), nil
}

func (p *PB) doMultipart(method, path string, fields map[string]string, fileField string, filePaths []string) ([]byte, int, error) {
	body, contentType, err := multipartBody(fields, fileField, filePaths)
	if err != nil {
		return nil, 0, err
	}
	req, err := http.NewRequest(method, p.BaseURL+path, body)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", contentType)
	if p.token != "" {
		req.Header.Set("Authorization", p.token)
	}
	resp, err := p.http.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return data, resp.StatusCode, nil
}

// CreateRecordMultipart creates a record with scalar fields and uploaded files.
func (p *PB) CreateRecordMultipart(coll string, fields map[string]string, fileField string, filePaths []string) (string, error) {
	data, status, err := p.doMultipart("POST", "/api/collections/"+coll+"/records", fields, fileField, filePaths)
	if err != nil {
		return "", err
	}
	if status != 200 {
		return "", fmt.Errorf("create %s (multipart) failed (%d): %s", coll, status, data)
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(data, &out); err != nil {
		return "", err
	}
	return out.ID, nil
}

// UpdateRecordMultipart updates a record with scalar fields and uploaded files.
func (p *PB) UpdateRecordMultipart(coll, id string, fields map[string]string, fileField string, filePaths []string) error {
	data, status, err := p.doMultipart("PATCH", "/api/collections/"+coll+"/records/"+id, fields, fileField, filePaths)
	if err != nil {
		return err
	}
	if status != 200 {
		return fmt.Errorf("update %s/%s (multipart) failed (%d): %s", coll, id, status, data)
	}
	return nil
}

func (p *PB) DeleteRecord(coll, id string) error {
	status, data, err := p.do("DELETE", "/api/collections/"+coll+"/records/"+id, nil)
	if err != nil {
		return err
	}
	if status != 204 && status != 200 {
		return fmt.Errorf("delete %s/%s failed (%d): %s", coll, id, status, data)
	}
	return nil
}
