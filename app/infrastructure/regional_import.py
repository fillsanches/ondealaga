from sqlalchemy import Connection, text

from app.domain.proposals import OccurrenceProposal, ProposalEvidence
from app.infrastructure.brazil_data import ImportedEvent, Municipality
from app.infrastructure.proposals import insert_proposal


def import_municipalities(connection: Connection, items: list[Municipality]) -> None:
    # Serialize regional catalog updates, including concurrent first imports.
    connection.execute(text("SELECT pg_advisory_xact_lock(724331, 1)"))
    for item in items:
        values = {"code": item.code, "name": item.name, "state": item.state}
        locality_id = find_municipality(connection, item.code)
        if locality_id is None:
            matches = (
                connection.execute(
                    text(
                        """
                    SELECT l.id FROM localities l
                    WHERE l.country_code = 'BR' AND l.subdivision_code IN (:state, 'BR-' || :state)
                      AND l.name_search_key = location_search_key(:name)
                      AND NOT EXISTS (
                        SELECT 1 FROM locality_external_identifiers e
                        WHERE e.locality_id = l.id AND e.identifier_system = 'IBGE'
                      )
                    LIMIT 2
                    """
                    ),
                    values,
                )
                .scalars()
                .all()
            )
            if len(matches) > 1:
                raise ValueError(
                    f"Há mais de um cadastro para {item.name}/{item.state}."
                )
            locality_id = (
                matches[0]
                if matches
                else connection.execute(
                    text(
                        """
                    INSERT INTO localities (name, country_code, subdivision_code)
                    VALUES (:name, 'BR', :state) RETURNING id
                    """
                    ),
                    values,
                ).scalar_one()
            )
            connection.execute(
                text(
                    """
                    INSERT INTO locality_external_identifiers
                        (locality_id, country_code, identifier_system, identifier_value)
                    VALUES (:id, 'BR', 'IBGE', :code)
                    """
                ),
                {"id": locality_id, "code": item.code},
            )
        connection.execute(
            text(
                "UPDATE localities SET name = :name, subdivision_code = :state WHERE id = :id"
            ),
            {**values, "id": locality_id},
        )


def find_municipality(connection: Connection, code: str) -> int | None:
    return connection.execute(
        text(
            """
            SELECT locality_id FROM locality_external_identifiers
            WHERE country_code = 'BR' AND identifier_system = 'IBGE' AND identifier_value = :code
            """
        ),
        {"code": code},
    ).scalar_one_or_none()


def import_events(
    connection: Connection, events: list[ImportedEvent]
) -> tuple[list[int], int, int]:
    connection.execute(text("SELECT pg_advisory_xact_lock(724331, 2)"))
    created = []
    repeated = missing = 0
    sources = {}
    for event in events:
        locality_id = find_municipality(connection, event.code)
        if locality_id is None:
            missing += 1
            continue
        if connection.execute(
            text("SELECT 1 FROM imported_occurrence_proposals WHERE import_key = :key"),
            {"key": event.key},
        ).scalar_one_or_none():
            repeated += 1
            continue
        if event.source not in sources:
            source_id = connection.execute(
                text("SELECT min(id) FROM sources WHERE name = :name"),
                {"name": event.source},
            ).scalar_one()
            if source_id is None:
                source_id = connection.execute(
                    text("INSERT INTO sources (name) VALUES (:name) RETURNING id"),
                    {"name": event.source},
                ).scalar_one()
            sources[event.source] = source_id
        year, month, day = event.date_parts
        proposal = OccurrenceProposal(
            locality_id,
            event.event_type,
            year,
            month,
            day,
            event.location,
            (ProposalEvidence(sources[event.source], event.url),),
        )
        proposal_id = insert_proposal(connection, proposal)
        connection.execute(
            text(
                """
                INSERT INTO imported_occurrence_proposals (import_key, proposal_id, evidence_text)
                VALUES (:key, :id, :evidence)
                """
            ),
            {"key": event.key, "id": proposal_id, "evidence": event.evidence},
        )
        created.append(proposal_id)
    return created, repeated, missing
