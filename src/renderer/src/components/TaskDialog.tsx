import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useDataVersion } from '@/lib/data'
import type { ISODate, Task } from '@shared/types'
import { DatePicker } from './DatePicker'
import { StudentSelect } from './StudentSelect'
import { Button, ConfirmDialog, ErrorNote, Field, Modal } from './ui'

export function TaskDialog({
  task,
  dueDate,
  onClose
}: {
  task?: Task
  dueDate?: ISODate | null
  onClose: () => void
}) {
  const { bump } = useDataVersion()
  const [title, setTitle] = useState(task?.title ?? '')
  const [due, setDue] = useState<ISODate | null>(task ? task.dueDate : (dueDate ?? null))
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [studentId, setStudentId] = useState<number | null>(task?.studentId ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const input = { title, notes, dueDate: due, studentId }
      if (task) await api.tasks.update(task.id, input)
      else await api.tasks.create(input)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!task) return
    try {
      await api.tasks.remove(task.id)
      bump()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <>
      <Modal
        title={task ? 'עריכת משימה' : 'משימה חדשה'}
        onClose={onClose}
        footer={
          <>
            <Button variant="primary" onClick={save} disabled={saving || !title.trim()}>
              שמירה
            </Button>
            <Button variant="ghost" onClick={onClose}>
              ביטול
            </Button>
            {task && (
              <Button variant="danger" className="ms-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
                מחיקה
              </Button>
            )}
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
          <Field label="מה צריך לעשות?">
            <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} />
          </Field>
          <Field label="עד מתי? (לא חובה)">
            <DatePicker value={due} onChange={setDue} allowClear placeholder="ללא תאריך" />
          </Field>
          <div>
            <span className="label">קשורה לתלמיד (לא חובה)</span>
            <StudentSelect value={studentId} onChange={setStudentId} allowNone noneLabel="לא קשורה לתלמיד" />
          </div>
          <Field label="הערות">
            <textarea className="field min-h-24 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
          </Field>
          <ErrorNote message={error} />
          <button type="submit" hidden />
        </form>
      </Modal>
      {confirmDelete && task && (
        <ConfirmDialog
          title="מחיקת משימה"
          message={
            <>
              למחוק את המשימה <b>{task.title}</b>?
            </>
          }
          actions={[{ label: 'מחיקה', variant: 'danger', onClick: () => void remove() }]}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </>
  )
}
