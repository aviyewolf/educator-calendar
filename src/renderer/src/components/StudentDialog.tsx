import { useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion, useNavigate } from '@/lib/data'
import type { Student } from '@shared/types'
import { Button, ErrorNote, Field, Modal } from './ui'

export function StudentDialog({ student, onClose }: { student?: Student; onClose: () => void }) {
  const { bump } = useDataVersion()
  const navigate = useNavigate()
  const [name, setName] = useState(student?.name ?? '')
  const [className, setClassName] = useState(student?.className ?? '')
  const [notes, setNotes] = useState(student?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const input = { name, className, notes }
      const saved = student ? await api.students.update(student.id, input) : await api.students.create(input)
      bump()
      onClose()
      if (!student) navigate('students', saved.id)
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={student ? 'עריכת פרטי תלמיד' : 'תלמיד חדש'}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={save} disabled={saving || !name.trim()}>
            שמירה
          </Button>
          <Button variant="ghost" onClick={onClose}>
            ביטול
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid grid-cols-[1fr_9rem] gap-3">
          <Field label="שם" hint="מומלץ שם פרטי ואות ראשונה של שם המשפחה.">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="יוסי כ." maxLength={100} />
          </Field>
          <Field label="כיתה">
            <input className="field" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="ז׳2" maxLength={50} />
          </Field>
        </div>
        <Field label="רקע (לא חובה)" hint="מה חשוב לזכור על התלמיד. מופיע בראש התיק.">
          <textarea className="field min-h-28 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={10000} />
        </Field>
        <ErrorNote message={error} />
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
