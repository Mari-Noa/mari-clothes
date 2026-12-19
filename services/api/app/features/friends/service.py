from app.features.closet.service import ClosetService
from app.features.friends.models import Friendship
from app.features.friends.repository import FriendRepository
from app.features.friends.schemas import FriendCloset, FriendsOut, Person
from app.features.users.service import AuthError


class FriendService:
    """Friend rules. A closet is only shown to accepted friends, never to someone who just asked."""

    def __init__(self, repo: FriendRepository, closets: ClosetService):
        self.repo, self.closets = repo, closets

    def friends(self, user_id: int) -> FriendsOut:
        out = FriendsOut(friends=[], incoming=[], outgoing=[])
        for f, other in self.repo.of(user_id):
            group = out.friends if f.accepted else out.incoming if f.to_id == user_id else out.outgoing
            group.append(Person(id=f.id, user_id=other.id, name=other.name))
        return out

    def ask(self, user_id: int, email: str) -> FriendsOut:
        other = self.repo.user_by_email(email.lower())
        if not other:
            # Says whether the address has an account, which sign-up already reveals too.
            raise AuthError(404, "No one with that email uses Mari Clothes yet")
        if other.id == user_id:
            raise AuthError(422, "That's you!")
        existing = self.repo.between(user_id, other.id)
        if existing and existing.to_id == user_id:
            existing.accepted = True  # they already asked you, so asking back means yes
        elif not existing:
            self.repo.add(Friendship(from_id=user_id, to_id=other.id))
        self.repo.commit()
        return self.friends(user_id)

    def accept(self, user_id: int, friendship_id: int) -> FriendsOut:
        f = self.repo.get(friendship_id)
        if not f or f.to_id != user_id:  # only the person who was asked can say yes
            raise AuthError(404, "Request not found")
        f.accepted = True
        self.repo.commit()
        return self.friends(user_id)

    def remove(self, user_id: int, friendship_id: int) -> FriendsOut:
        """Decline, cancel or unfriend: either side can end it."""
        f = self.repo.get(friendship_id)
        if not f or user_id not in (f.from_id, f.to_id):
            raise AuthError(404, "Request not found")
        self.repo.delete(f)
        self.repo.commit()
        return self.friends(user_id)

    def closet(self, user_id: int, friend_id: int) -> FriendCloset:
        f = self.repo.between(user_id, friend_id)
        if not f or not f.accepted:
            raise AuthError(404, "Not your friend yet")
        return FriendCloset(
            name=self.repo.user(friend_id).name,
            sections=[s for s in self.closets.sections(friend_id) if s.item_count],
            items=self.closets.items(friend_id),
        )
